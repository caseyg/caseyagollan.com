import type { RequestHandler } from './$types';
import { composerDraftItem } from '$lib/post-index';
import { composerDraftKey } from '$lib/draft-hill';
import { ProtocolError } from '$lib/server/publishing/auth';
import { composerContext } from '$lib/server/publishing/composer-route';
import { combineStoredDrafts, previewCombine } from '$lib/server/publishing/draft-combine';
import { validateEditorSubmission } from '$lib/server/publishing/syndication-editor';
import { dropHillDraft } from '$lib/server/draft-hill';
import { combineOutlineDrafts, readTagOutlines } from '$lib/server/tag-outline';
import { cleanNewTitles, draftRef, placesTaken } from '$lib/tag-outline';

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };

const refused = (cause: unknown) => {
	if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
	throw cause;
};
const signIn = () => Response.json({ error: 'Sign in to manage drafts.' }, { status: 401, headers: PRIVATE });
/** A title as the series editor sends one, made safe. */
const titleOf = (title: unknown) => cleanNewTitles([{ ref: draftRef('x'), title }])[0]?.title;
const missing = () => Response.json({ error: 'Drafts are not configured.' }, { status: 503, headers: PRIVATE });

/**
 * One draft dropped onto another in the drafts list or a series (`src/lib/draft-combine.ts`), the
 * owner's only. `GET ?into=&from=` answers what the two become and what doesn't carry over, changing
 * nothing; `POST { into, from }` (CSRF, `x-csrf-token`) saves it as `into` and deletes `from`, which
 * leaves the hill chart; on tag outlines one line stands for both. `intoTitle` and `fromTitle` are
 * titles written for them and not saved yet.
 */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const context = await composerContext(request, platform?.env);
	if (!context) return signIn();
	if (!context.drafts) return missing();
	const [into, from] = [url.searchParams.get('into') ?? '', url.searchParams.get('from') ?? ''];
	try {
		const [preview, outlines] = await Promise.all([
			previewCombine(context.drafts, into, from, { into: titleOf(url.searchParams.get('intoTitle')), from: titleOf(url.searchParams.get('fromTitle')) }),
			readTagOutlines(context.config)
		]);
		const taken = placesTaken(outlines, draftRef(into), draftRef(from));
		const notes = [...preview.notes, ...(taken.length ? [`It takes the second draft’s place in ${taken.map((tag) => `#${tag}`).join(', ')}.`] : [])];
		return Response.json({ ...preview, notes }, { headers: PRIVATE });
	}
	catch (cause) { return refused(cause); }
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const context = await composerContext(request, platform?.env);
	if (!context) return signIn();
	try {
		await validateEditorSubmission(request, context.session, request.headers.get('x-csrf-token'));
		if (!context.drafts) return missing();
		const body = await request.json().catch(() => null) as { into?: unknown; from?: unknown; intoTitle?: unknown; fromTitle?: unknown } | null;
		if (typeof body?.into !== 'string' || typeof body.from !== 'string') throw new ProtocolError(400, 'invalid_request', 'Choose two drafts to combine.');
		const { id, into, from, kept, kind, title, tags } = await combineStoredDrafts(context.drafts, body.into, body.from, { into: titleOf(body.intoTitle), from: titleOf(body.fromTitle) });
		if (!kept) await dropHillDraft(platform?.env?.PUBLISHING_STATE, composerDraftKey(from));
		await combineOutlineDrafts(context.config, { ...(kept ? {} : { from }), into, as: id, title });
		return Response.json({ item: composerDraftItem({ id, kind, title, tags, updated: new Date().toISOString() }), kept }, { headers: PRIVATE });
	} catch (cause) { return refused(cause); }
};
