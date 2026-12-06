import { error, fail, isRedirect, redirect } from '@sveltejs/kit';
import { renamedPermalink } from '$lib/server/renamed-posts';
import type { Actions, PageServerLoad } from './$types';
import { validPostParams } from '$lib/server/github-posts';
import { publishingConfig } from '$lib/server/publishing/config';
import { ProtocolError } from '$lib/server/publishing/auth';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';
import { deleteEditorPost, loadEditorSource, restoreEditorPost, saveEditorPost, type ContentFormat, type EditorFields } from '$lib/server/publishing/post-editor';
import { closePullRequestIfEmpty, mergePullRequestBranch, pullRequestBranch } from '$lib/server/publishing/content-drafts';
import { contentDraftKey } from '$lib/draft-hill';
import { fieldsFromProperties } from '$lib/server/publishing/composer';
import { retypeEditorPost, storedKind } from '$lib/server/publishing/post-retype';
import { dropHillDraft } from '$lib/server/draft-hill';
import type { PublishingConfig } from '$lib/server/publishing/micropub';

export const prerender = false;

type Params = { year: string; month: string; day: string; slug: string };
const postUrl = (params: Params, me: string) => new URL(`/${params.year}/${params.month}/${params.day}/${encodeURIComponent(params.slug)}/`, me).href;
// Micropub accepts 128 KiB of JSON; form encoding can triple the size of the same text.
const FORM_LIMIT = 512 * 1024;

/**
 * `?pr=21` edits the post on that pull request's branch in the content repository, where a
 * draft can wait unmerged. Without it the post is read from the published branch.
 */
async function editingTarget(config: PublishingConfig, url: URL) {
	const pr = url.searchParams.get('pr');
	if (pr === null) return { target: config, pull: undefined };
	if (!/^\d{1,9}$/.test(pr)) throw new ProtocolError(404, 'invalid_request', 'Pull request not found.');
	const pull = await pullRequestBranch(config, Number(pr));
	return { target: { ...config, branch: pull.ref }, pull };
}

export const load: PageServerLoad = async ({ request, params, platform, setHeaders, url }) => {
	// Native form POSTs send Origin: null under no-referrer; preserve same-site origins.
	setHeaders({ 'cache-control': 'no-store', 'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'", 'referrer-policy': 'same-origin', 'x-robots-tag': 'noindex, nofollow' });
	if (!validPostParams(params)) error(404, 'Post not found');
	// An old address of a renamed post opens the editor at its new one.
	const renamed = await renamedPermalink(params, 'edit/');
	if (renamed) redirect(308, renamed);
	const session = await editorSession(request, platform?.env ?? {});
	if (!session) return { signedIn: false as const };
	const config = publishingConfig(platform?.env);
	if (!config) error(503, 'Publishing is unavailable.');
	// The post is streamed: the page shell renders at once and fills in when GitHub answers.
	const editor = editingTarget(config, url).then(async ({ target, pull }) => {
		const { properties, ...source } = await loadEditorSource(target, postUrl(params, config.me));
		// What the post-type menu needs to say what a change of type would do: the post as the composer's form holds it.
		const kind = storedKind(source.path);
		return {
			...source,
			retype: kind ? { kind, fields: fieldsFromProperties(kind, properties) } : undefined,
			github: source.path ? `https://github.com/${config.owner}/${config.repo}/blob/${target.branch.split('/').map(encodeURIComponent).join('/')}/${source.path.split('/').map(encodeURIComponent).join('/')}` : undefined,
			pull: pull ? { number: pull.number, title: pull.title, url: pull.url } : undefined,
			error: undefined
		};
	}).catch((cause: unknown) => {
		if (!(cause instanceof ProtocolError)) console.warn(JSON.stringify({ event: 'post_editor_load_failed' }));
		// A deleted post is kept, so the page offers to restore it.
		if (cause instanceof ProtocolError && cause.status === 410) return { error: 'This post was deleted.', deleted: true };
		return { error: cause instanceof ProtocolError ? cause.message : 'The post could not be loaded. Reload to try again.', deleted: false };
	});
	// Set after a save that moved the post here from its old address.
	const moved = url.searchParams.has('moved');
	// Set after Publish merged the pull request the draft was on.
	const merged = /^\d{1,9}$/.test(url.searchParams.get('merged') ?? '') ? Number(url.searchParams.get('merged')) : undefined;
	// Set after the post-type menu changed the post's type.
	const retyped = url.searchParams.has('retyped');
	// Set after a deleted post was restored.
	const restored = url.searchParams.has('restored');
	return { signedIn: true as const, csrf: session.csrf, editor, moved, merged, retyped, restored };
};

/** The properties panel posts its rows as JSON: { key: [values] }. Anything else is ignored. */
function frontmatter(value: string | null): Record<string, string[]> | undefined {
	if (!value) return;
	try {
		const parsed: unknown = JSON.parse(value);
		if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return;
		return Object.fromEntries(Object.entries(parsed).filter(([, values]) => Array.isArray(values) && values.every(item => typeof item === 'string')));
	} catch { return; }
}

/** The photos panel posts alt text as a JSON list of strings, one per photo. */
function photoAlts(value: string | null): string[] | undefined {
	if (!value) return;
	try {
		const parsed: unknown = JSON.parse(value);
		return Array.isArray(parsed) && parsed.every(item => typeof item === 'string') ? parsed : undefined;
	} catch { return; }
}

export const actions: Actions = {
	default: async ({ request, params, platform, url }) => {
		if (!validPostParams(params)) error(404, 'Post not found');
		const session = await editorSession(request, platform?.env ?? {});
		if (!session) return fail(401, { message: 'Sign in to edit this post.' });
		if (request.headers.get('content-type')?.split(';')[0] !== 'application/x-www-form-urlencoded') return fail(415, { message: 'Submit the edit form.' });
		const reader = request.body?.getReader();
		const decoder = new TextDecoder();
		let text = '', size = 0;
		if (reader) while (true) {
			const { done, value } = await reader.read();
			if (done) break;
			size += value.byteLength;
			if (size > FORM_LIMIT) { await reader.cancel(); return fail(413, { message: 'The post is too large to save from this form.' }); }
			text += decoder.decode(value, { stream: true });
		}
		const values = new URLSearchParams(text + decoder.decode());
		const format = values.get('format');
		const fields: EditorFields = {
			// A form without a title field leaves the title untouched.
			name: values.get('name') ?? undefined,
			content: values.get('content') ?? '', format: (['text', 'markdown', 'html'].includes(format ?? '') ? format : 'markdown') as ContentFormat,
			// The Publish button publishes whatever the status row says.
			// Unpublish saves the form as a draft.
			status: values.get('intent') === 'unpublish' || (values.get('intent') !== 'publish' && values.get('status') === 'draft') ? 'draft' : 'published',
			properties: frontmatter(values.get('properties')),
			photoAlts: photoAlts(values.get('photo-alts')),
			slug: values.get('slug') ?? undefined
		};
		try {
			await validateEditorSubmission(request, session, values.get('csrf'));
			const config = publishingConfig(platform?.env);
			if (!config) error(503, 'Publishing is unavailable.');
			const { target, pull } = await editingTarget(config, url);
			if (values.get('intent') === 'delete') {
				// The bar's Delete: the post's file is removed, draft or published.
				const outcome = await deleteEditorPost(target, postUrl(params, config.me), values.get('revision') ?? '', { unmerged: !!pull });
				await dropHillDraft(platform?.env?.PUBLISHING_STATE, contentDraftKey(new URL(postUrl(params, config.me)).pathname));
				if (pull) await closePullRequestIfEmpty(config, pull).catch(() => false);
				// A kept post's editor is where it can be restored.
				redirect(303, outcome === 'marked' ? `${new URL(postUrl(params, config.me)).pathname}edit/` : `/new/note/?deleted=${outcome === 'deleted' ? 'post' : '1'}`);
			}
			if (values.get('intent') === 'restore') {
				await restoreEditorPost(target, postUrl(params, config.me));
				redirect(303, `${new URL(postUrl(params, config.me)).pathname}edit/?restored`);
			}
			if (values.get('intent') === 'retype') {
				// The post-type menu: the form is saved and the post filed under its new type in one update.
				const address = new URL(await retypeEditorPost(target, postUrl(params, config.me), values.get('revision') ?? '', fields, values.get('to') ?? '')).pathname;
				redirect(303, `${address}edit/?retyped${pull ? `&pr=${pull.number}` : ''}`);
			}
			const saved = await saveEditorPost(target, postUrl(params, config.me), values.get('revision') ?? '', fields);
			const address = typeof saved === 'string' ? new URL(saved).pathname : new URL(postUrl(params, config.me)).pathname;
			if (pull && fields.status === 'published') {
				// Publishing a pull request's draft lands its branch on the published branch.
				await mergePullRequestBranch(config, pull);
				redirect(303, `${address}edit/?merged=${pull.number}`);
			}
			// A new slug moved the post: continue editing at its new address.
			if (typeof saved === 'string') redirect(303, `${address}edit/?moved${pull ? `&pr=${pull.number}` : ''}`);
			// A save made without leaving the page needs the version it made, for the next save to build on.
			const revision = saved && request.headers.get('x-sveltekit-action') ? (await loadEditorSource(target, postUrl(params, config.me))).revision : undefined;
			if (pull) return { saved, revision, message: saved ? `Saved to pull request #${pull.number}.` : 'No changes to save.' };
			if (values.get('intent') === 'unpublish') return { saved: true, message: 'Unpublished. The public page goes away after the site rebuilds, usually within a few minutes.' };
			const publishing = values.get('intent') === 'publish';
			return { saved, revision, message: saved ? `${publishing ? 'Published' : 'Saved'}. The public page updates after the site rebuilds, usually within a few minutes.` : 'No changes to save.' };
		} catch (cause) {
			if (isRedirect(cause)) throw cause;
			// The delete form carries no post, so a failed delete leaves what is on the page from the stored post.
			const bare = ['delete', 'restore'].includes(values.get('intent') ?? '');
			const kept = bare ? {} : { fields };
			if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message, ...kept });
			console.warn(JSON.stringify({ event: 'post_editor_failed' }));
			return fail(503, { message: values.get('intent') === 'restore' ? 'The post could not be restored. Reload before trying again.' : values.get('intent') === 'delete' ? 'The post could not be deleted. Reload before trying again.' : 'The post could not be saved. Reload before trying again.', ...kept });
		}
	}
};
