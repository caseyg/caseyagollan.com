import type { RequestHandler } from './$types';
import { composerDraftItem } from '$lib/post-index';
import { ProtocolError } from '$lib/server/publishing/auth';
import { draftStore } from '$lib/server/publishing/composer-route';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };
const MAX_MOVES = 200;

const refused = (cause: unknown) => {
	if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
	throw cause;
};

/** The drafts store when it is the drafts hub, the only place that keeps Casey's own order. */
function hubStore(env: App.Platform['env'] | undefined) {
	const store = draftStore(env);
	return store && 'place' in store ? store : undefined;
}

/**
 * Casey's own order of drafts, as the drafts page keeps it in step with the other devices.
 * `GET ?id=` gives one hub draft's line as it is now (`item: null` once it's gone from the list),
 * which the page asks for when the hub says a draft changed; `POST { positions }` (owner and
 * CSRF, `x-csrf-token`) moves drafts, writing each one's new position on the hub.
 */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to see drafts.' }, { status: 401, headers: PRIVATE });
	const store = hubStore(env);
	if (!store) return Response.json({ error: 'Drafts aren’t on the drafts hub here.' }, { status: 404, headers: PRIVATE });
	try {
		const line = await store.summary(url.searchParams.get('id') ?? '');
		return Response.json({ item: line ? composerDraftItem(line) : null }, { headers: PRIVATE });
	} catch (cause) { return refused(cause); }
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	try { await validateEditorSubmission(request, session, request.headers.get('x-csrf-token')); }
	catch (cause) { return refused(cause); }
	const store = hubStore(env);
	if (!store) return Response.json({ error: 'Drafts aren’t on the drafts hub here.' }, { status: 404, headers: PRIVATE });
	const body = await request.json().catch(() => null) as { positions?: unknown } | null;
	const entries = body?.positions && typeof body.positions === 'object' ? Object.entries(body.positions as Record<string, unknown>) : [];
	const positions = Object.fromEntries(entries.filter((entry): entry is [string, number] => typeof entry[1] === 'number' && Number.isFinite(entry[1])));
	if (!entries.length || Object.keys(positions).length !== entries.length || entries.length > MAX_MOVES) {
		return Response.json({ error: 'That move isn’t valid.' }, { status: 400, headers: PRIVATE });
	}
	try { await store.place(positions); }
	catch (cause) { return refused(cause); }
	return new Response(null, { status: 204, headers: PRIVATE });
};
