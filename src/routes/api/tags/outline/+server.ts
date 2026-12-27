import type { RequestHandler } from './$types';
import { getAllPosts, tagsWithPages } from '$lib/posts';
import { cleanOutline, draftRef, hideDraft, outlineFor, outlinesHold, refFromHillKey, sameRef, showDraft, withOutline } from '$lib/tag-outline';
import { tagKey, tagName, tagSpeller } from '$lib/tag-tree';
import { TAG_TREE } from '$lib/data/tag-tree';
import { changeTagOutlines, ownerOutline, readTagOutlines } from '$lib/server/tag-outline';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { ProtocolError } from '$lib/server/publishing/auth';
import { draftStore } from '$lib/server/publishing/composer-route';
import { publishingConfig } from '$lib/server/publishing/config';
import { readPostingSettings } from '$lib/server/publishing/posting-settings';
import { listContentDrafts } from '$lib/server/publishing/content-drafts';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };

/** Every draft kept anywhere, for the owner: the drafts hub or repository, and the content repository. */
async function allDrafts(env: App.Platform['env'] | undefined) {
	const config = publishingConfig(env);
	const store = draftStore(env);
	const [composer, content] = await Promise.all([
		store ? store.list().catch(() => []) : Promise.resolve([]),
		config ? listContentDrafts(config, fetch, bundledDraftPaths()).then(({ drafts }) => drafts, () => []) : Promise.resolve([])
	]);
	return { composer, content };
}

/**
 * The owner's view of outlines, read fresh from the content repository. `?tag=` gives that tag's
 * outline with drafts' current titles and what could go on it; `?key=` (a hill chart key, as the
 * draft editors know their draft) says whether that draft is on any tag's page. Visitors get 401:
 * the outlines they see are on the pages themselves.
 */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change outlines.' }, { status: 401, headers: PRIVATE });
	const config = publishingConfig(env);
	const outlines = await readTagOutlines(config);
	const key = url.searchParams.get('key');
	if (key !== null) {
		const ref = refFromHillKey(key);
		return Response.json({ csrf: session.csrf, canSave: !!config, shown: !!ref && outlinesHold(outlines, ref) }, { headers: PRIVATE });
	}
	const tag = tagName(url.searchParams.get('tag'));
	if (!tag) return Response.json({ error: 'Name a tag.' }, { status: 400, headers: PRIVATE });
	const entries = outlineFor(outlines, tag, tagSpeller(TAG_TREE));
	const posts = await getAllPosts();
	const { composer, content } = await allDrafts(env);
	const series = outlines.map((outline) => outline.tag);
	const tags = new Set([...tagsWithPages(posts), ...TAG_TREE.tags.map((one) => tagKey(one.name)), ...series.map(tagKey)]);
	const { lines, candidates, others } = ownerOutline(tag, entries, posts, composer, content, tags, outlines);
	return Response.json({ csrf: session.csrf, canSave: !!config, lines, candidates, others }, { headers: PRIVATE });
};

/**
 * Changes outlines, owner only, with the session's CSRF token; each change is a commit to the
 * content repository's `pages/tags/outlines.md`, carried to the pages by the rebuild.
 * `{ tag, entries }` sets a tag's whole outline (as reordered on its page); `{ action: 'show' | 'hide', key }`
 * puts a draft (by its hill chart key) on the outline of each tag it carries, or takes it off all.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.status === 401 ? 'Sign in to change outlines.' : cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const config = publishingConfig(env);
	if (!config) return Response.json({ error: 'Outlines can’t be saved here.' }, { status: 503, headers: PRIVATE });
	const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
	try {
		// A line typed into the outline becomes a new article draft carrying the series' tag; the page puts it on the outline.
		if (body.action === 'new') {
			const tag = tagName(body.tag);
			const title = typeof body.title === 'string' ? body.title.replace(/\s+/g, ' ').trim().slice(0, 200) : '';
			const store = draftStore(env);
			if (!tag || !title) return Response.json({ error: 'Name the draft.' }, { status: 400, headers: PRIVATE });
			if (!store) return Response.json({ error: 'Drafts can’t be saved here.' }, { status: 503, headers: PRIVATE });
			const { format } = await readPostingSettings(env?.PUBLISHING_STATE);
			const saved = await store.save('article', { name: title, category: tagSpeller(TAG_TREE)(tag), format });
			const ref = draftRef(saved.id);
			return Response.json({ candidate: { ref, title, href: `/new/article/?draft=${encodeURIComponent(saved.id)}`, draft: true } }, { headers: PRIVATE });
		}
		if (body.action === 'show' || body.action === 'hide') {
			const ref = refFromHillKey(typeof body.key === 'string' ? body.key : '');
			if (!ref) return Response.json({ error: 'That isn’t a draft.' }, { status: 400, headers: PRIVATE });
			if (body.action === 'hide') {
				await changeTagOutlines(config, (outlines) => hideDraft(outlines, ref), 'Take a draft off its tag pages');
				return Response.json({ shown: false }, { headers: PRIVATE });
			}
			const { composer, content } = await allDrafts(env);
			const draft = composer.find((one) => refFromHillKey(`c:${one.id}`) === ref) ?? content.find((one) => sameRef(one.path) === sameRef(ref));
			if (!draft) return Response.json({ error: 'That draft wasn’t found.' }, { status: 404, headers: PRIVATE });
			if (!draft.tags?.length) return Response.json({ error: 'Give the draft a tag first.' }, { status: 422, headers: PRIVATE });
			await changeTagOutlines(config, (outlines) => showDraft(outlines, ref, draft.title, draft.tags!), 'Show a draft on its tag pages');
			return Response.json({ shown: true }, { headers: PRIVATE });
		}
		const tag = tagName(body.tag);
		if (!tag) return Response.json({ error: 'Name a tag.' }, { status: 400, headers: PRIVATE });
		const entries = cleanOutline(body.entries);
		const spell = tagSpeller(TAG_TREE);
		const { commit } = await changeTagOutlines(
			config,
			// The outline is kept under the tag as it is spelled now; one under an old spelling is replaced.
			(outlines) => withOutline(outlines.filter((outline) => tagKey(outline.tag) === tagKey(spell(tag)) || tagKey(spell(outline.tag)) !== tagKey(spell(tag))), spell(tag), entries),
			`Reorder #${tag}`
		);
		return Response.json({ entries, commit }, { headers: PRIVATE });
	} catch (cause) {
		console.error('Tag outline commit error:', cause);
		return Response.json({ error: 'The outline wasn’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
};
