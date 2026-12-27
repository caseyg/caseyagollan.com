import { error, fail, redirect } from '@sveltejs/kit';
import type { Actions, PageServerLoad } from './$types';
import { isComposerKind, type ComposerFields } from '$lib/composer-kinds';
import { convertFields } from '$lib/post-type-change';
import { ProtocolError } from '$lib/server/publishing/auth';
import { entryFromFields, fieldsFromForm, fieldsFromQuery, publishEntry, readForm } from '$lib/server/publishing/composer';
import { COMPOSER_HEADERS, composerContext, hubConfig } from '$lib/server/publishing/composer-route';
import { listContentDrafts } from '$lib/server/publishing/content-drafts';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { readPostingSettings } from '$lib/server/publishing/posting-settings';
import { syndicationTargets } from '$lib/server/publishing/delivery';
import { validateEditorSubmission } from '$lib/server/publishing/syndication-editor';
import { composerDraftKey } from '$lib/draft-hill';
import { draftTitle } from '$lib/server/publishing/draft-file';
import { dropHillDraft } from '$lib/server/draft-hill';
import { draftSeries, dropOutlineDraft, publishOutlineDraft, readTagOutlines } from '$lib/server/tag-outline';
import { draftRef } from '$lib/tag-outline';
import { videoPostsEnabled } from '$lib/server/video-post/access';

export const prerender = false;

/** Where a drafts list action goes back to: the composer or the drafts page, never elsewhere. */
function safeReturn(value: string): string | undefined {
	return /^\/(?:new\/[a-z]+\/|posts\/edit\/)(?:\?[\w=%&.-]*)?$/.test(value) ? value : undefined;
}

export const load: PageServerLoad = async ({ request, params, url, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	if (!isComposerKind(params.kind)) error(404, 'Unknown post type');
	const context = await composerContext(request, platform?.env);
	if (!context) return { signedIn: false as const, kind: params.kind };
	const { config, drafts } = context;
	let fields: ComposerFields = fieldsFromQuery(params.kind, url.searchParams);
	let draft: { id: string; sha: string; created: string; updated: string } | undefined;
	const id = url.searchParams.get('draft');
	if (id) {
		if (!drafts) error(503, 'Drafts are not configured.');
		try {
			const found = await drafts.read(id);
			if (!found) error(404, 'Draft not found');
			// A draft opens as the type it was saved as, unless its type is being changed (a POST to the new type's page).
			if (found.draft.kind !== params.kind && request.method !== 'POST') redirect(307, `/new/${found.draft.kind}/?draft=${encodeURIComponent(found.draft.id)}`);
			// A draft opened by the name it had as a JSON file goes to its address now.
			if (found.draft.id !== id && request.method !== 'POST') redirect(307, `/new/${found.draft.kind}/?draft=${encodeURIComponent(found.draft.id)}`);
			fields = found.draft.fields;
			draft = { id: found.draft.id, sha: found.sha, created: found.draft.created, updated: found.draft.updated };
		} catch (cause) {
			if (cause instanceof ProtocolError) error(cause.status, cause.message);
			throw cause;
		}
	}
	let list: Awaited<ReturnType<NonNullable<typeof drafts>['list']>> = [], draftsError = '';
	// The hub out of reach still lists every draft, from its snapshots in the drafts folder.
	try { if (drafts) { const listing = await drafts.list(); list = listing; draftsError = listing.unavailable ?? ''; } }
	catch (cause) { draftsError = cause instanceof ProtocolError ? cause.message : 'Drafts could not be loaded.'; }
	// Streamed: the composer is usable while GitHub is searched for posts marked draft.
	const contentDrafts = listContentDrafts(config, fetch, bundledDraftPaths()).catch(() => ({ drafts: [], error: 'Drafts in the content repository could not be loaded.' }));
	const { format: defaultFormat } = await readPostingSettings(platform?.env?.PUBLISHING_STATE);
	return {
		signedIn: true as const, kind: params.kind, csrf: context.session.csrf, fields, defaultFormat, draft, drafts: list, draftsError, contentDrafts, draftSeries: readTagOutlines(config).then((outlines) => draftSeries(outlines)),
		syndication: syndicationTargets(config), mediaEnabled: !!config.mediaEnabled, draftsEnabled: !!drafts, liveDrafts: !!hubConfig(platform?.env), videoPosts: videoPostsEnabled(platform?.env), timeZone: config.timeZone
	};
};

export const actions: Actions = {
	submit: async ({ request, params, platform }) => {
		if (!isComposerKind(params.kind)) error(404, 'Unknown post type');
		const kind = params.kind;
		const context = await composerContext(request, platform?.env);
		if (!context) return fail(401, { message: 'Sign in to post.' });
		let fields: ComposerFields = {};
		try {
			const values = await readForm(request);
			fields = fieldsFromForm(values);
			await validateEditorSubmission(request, context.session, values.get('csrf'));
			const intent = values.get('intent');
			const draftId = values.get('draft-id') || undefined;
			const existing = draftId && context.drafts ? await context.drafts.read(draftId) : null;
			if (draftId && !existing) throw new ProtocolError(404, 'invalid_request', 'This draft was published or discarded elsewhere.');
			// A draft on the drafts hub is saved as a change from the version opened, merging what changed since.
			if (existing && existing.sha !== values.get('draft-sha') && !(intent === 'save' && existing.document)) throw new ProtocolError(409, 'invalid_request', 'The draft changed since you opened it. Reload to see the latest version.');
			if (intent === 'save') {
				if (!context.drafts) throw new ProtocolError(503, 'temporarily_unavailable', 'Drafts are not configured.');
				const saved = await context.drafts.save(kind, fields, existing ?? undefined, values.get('draft-sha') ?? undefined);
				redirect(303, `/new/${kind}/?draft=${encodeURIComponent(saved.id)}&saved=1`);
			}
			if (intent !== 'publish') throw new ProtocolError(400, 'invalid_request', 'Choose Publish or Save draft.');
			const location = await publishEntry(context.config, entryFromFields(kind, fields, context.config.timeZone));
			let warning = '';
			if (existing) await publishOutlineDraft(context.config, existing.draft.id, location, draftTitle(kind, fields));
			if (existing && context.drafts) {
				try { await context.drafts.remove(existing); await dropHillDraft(platform?.env?.PUBLISHING_STATE, composerDraftKey(existing.draft.id)); }
				catch { warning = ' The draft could not be removed from the drafts repository; delete it from the drafts list.'; }
			}
			redirect(303, `/new/${kind}/?published=${encodeURIComponent(location)}${warning ? '&draft-kept=1' : ''}`);
		} catch (cause) {
			if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message, fields });
			throw cause;
		}
	},
	/**
	 * Save draft from the page as it stands: the same save as `submit` with `intent=save`, answered
	 * with the draft's id and its new version instead of a new page, so writing carries on unbroken.
	 */
	save: async ({ request, params, platform }) => {
		if (!isComposerKind(params.kind)) error(404, 'Unknown post type');
		const kind = params.kind;
		const context = await composerContext(request, platform?.env);
		if (!context) return fail(401, { message: 'Sign in to post.' });
		try {
			const values = await readForm(request);
			const fields = fieldsFromForm(values);
			await validateEditorSubmission(request, context.session, values.get('csrf'));
			if (!context.drafts) throw new ProtocolError(503, 'temporarily_unavailable', 'Drafts are not configured.');
			const draftId = values.get('draft-id') || undefined;
			const existing = draftId ? await context.drafts.read(draftId) : null;
			if (draftId && !existing) throw new ProtocolError(404, 'invalid_request', 'This draft was published or discarded elsewhere.');
			if (existing && !existing.document && existing.sha !== values.get('draft-sha')) throw new ProtocolError(409, 'invalid_request', 'The draft changed since you opened it. Reload to see the latest version.');
			const saved = await context.drafts.save(kind, fields, existing ?? undefined, values.get('draft-sha') ?? undefined);
			return { draft: { id: saved.id, sha: saved.sha, kind, title: draftTitle(kind, fields), created: existing?.draft.created ?? new Date().toISOString(), updated: new Date().toISOString() } };
		} catch (cause) {
			if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message });
			throw cause;
		}
	},
	/**
	 * The post-type menu: the form as typed for another type (`from`) comes here, to the page of the
	 * type it is changing to, and is answered with that type's form filled in. Nothing is saved; an
	 * open draft keeps its stored type until Save draft.
	 */
	retype: async ({ request, params, platform }) => {
		if (!isComposerKind(params.kind)) error(404, 'Unknown post type');
		const context = await composerContext(request, platform?.env);
		if (!context) return fail(401, { message: 'Sign in to post.' });
		let fields: ComposerFields = {};
		try {
			const values = await readForm(request);
			fields = fieldsFromForm(values);
			await validateEditorSubmission(request, context.session, values.get('csrf'));
			const from = values.get('from') ?? '';
			if (!isComposerKind(from)) throw new ProtocolError(400, 'invalid_request', 'Unknown post type.');
			return { fields: convertFields(from, params.kind, fields).fields };
		} catch (cause) {
			if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message, fields });
			throw cause;
		}
	},
	/**
	 * Changes a saved draft's type from a drafts list, without opening it: posted to the page of the
	 * type it becomes, its fields converted as the post-type menu converts them, and saved.
	 */
	move: async ({ request, params, platform }) => {
		if (!isComposerKind(params.kind)) error(404, 'Unknown post type');
		const kind = params.kind;
		const context = await composerContext(request, platform?.env);
		if (!context) return fail(401, { message: 'Sign in to manage drafts.' });
		let back = '';
		try {
			const values = await readForm(request, 16 * 1024);
			back = values.get('return') ?? '';
			await validateEditorSubmission(request, context.session, values.get('csrf'));
			if (!context.drafts) throw new ProtocolError(503, 'temporarily_unavailable', 'Drafts are not configured.');
			const found = await context.drafts.read(values.get('id') ?? '');
			if (!found) throw new ProtocolError(404, 'invalid_request', 'This draft was published or discarded elsewhere.');
			if (found.draft.kind !== kind) {
				const { fields } = convertFields(found.draft.kind, kind, found.draft.fields);
				const saved = await context.drafts.save(kind, fields, found, found.sha);
				if (back === `/new/${found.draft.kind}/?draft=${found.draft.id}`) back = `/new/${kind}/?draft=${encodeURIComponent(saved.id)}`;
			}
		} catch (cause) {
			if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message });
			throw cause;
		}
		redirect(303, safeReturn(back) ?? `/new/${kind}/`);
	},
	discard: async ({ request, params, platform }) => {
		const kind = isComposerKind(params.kind) ? params.kind : 'note';
		const context = await composerContext(request, platform?.env);
		if (!context) return fail(401, { message: 'Sign in to manage drafts.' });
		let back = '';
		try {
			const values = await readForm(request, 16 * 1024);
			back = values.get('return') ?? '';
			await validateEditorSubmission(request, context.session, values.get('csrf'));
			if (!context.drafts) throw new ProtocolError(503, 'temporarily_unavailable', 'Drafts are not configured.');
			const found = await context.drafts.read(values.get('id') ?? '');
			if (found) await context.drafts.remove(found);
			await dropHillDraft(platform?.env?.PUBLISHING_STATE, composerDraftKey(found?.draft.id ?? values.get('id') ?? ''));
			if (found) await dropOutlineDraft(context.config, draftRef(found.draft.id));
		} catch (cause) {
			if (cause instanceof ProtocolError) return fail(cause.status, { message: cause.message });
			throw cause;
		}
		// The drafts page sends its deletes here too, and goes back to itself.
		redirect(303, back === '/posts/edit/' ? '/posts/edit/?deleted=1' : `/new/${kind}/?deleted=1`);
	}
};
