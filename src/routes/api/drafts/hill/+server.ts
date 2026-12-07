import type { RequestHandler } from './$types';
import { applyHillAction, parseHillAction, publicDots } from '$lib/draft-hill';
import { HILL_FRESH_MS, readHill, refreshHill, writeHill } from '$lib/server/draft-hill';
import { ProtocolError } from '$lib/server/publishing/auth';
import { createDraftStore } from '$lib/server/publishing/composer';
import { draftsConfig, publishingConfig } from '$lib/server/publishing/config';
import { listContentDrafts } from '$lib/server/publishing/content-drafts';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };
const PUBLIC = { 'cache-control': 'public, max-age=60', vary: 'Cookie' };

/**
 * Visitors get places and titles of the drafts on the hill, nothing else. The owner gets every
 * draft with its edit address and a CSRF token, with the drafts listed again from GitHub when
 * the last listing is old (or `?fresh=1`, after saving one).
 */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const env = platform?.env;
	const bucket = env?.PUBLISHING_STATE;
	let file = await readHill(bucket);
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ dots: publicDots(file.items) }, { headers: PUBLIC });

	let error: string | undefined;
	const config = publishingConfig(env);
	if (config && bucket && (url.searchParams.has('fresh') || Date.now() - file.listed > HILL_FRESH_MS)) {
		const drafts = draftsConfig(env);
		const store = drafts ? createDraftStore(drafts) : undefined;
		const before = JSON.stringify(file.items);
		({ file, error } = await refreshHill(file, { composer: store ? () => store.list() : undefined, content: () => listContentDrafts(config, fetch, bundledDraftPaths()) }));
		if (!error || JSON.stringify(file.items) !== before) await writeHill(bucket, file);
	}
	return Response.json({ owner: true, canSave: !!bucket, csrf: session.csrf, items: file.items, ...(error ? { error } : {}) }, { headers: PRIVATE });
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.status === 401 ? 'Sign in to change the hill chart.' : cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const bucket = env?.PUBLISHING_STATE;
	if (!bucket) return Response.json({ error: 'The hill chart can’t be saved here.' }, { status: 503, headers: PRIVATE });
	const action = parseHillAction(await request.json().catch(() => null));
	if (!action) return Response.json({ error: 'That change isn’t valid.' }, { status: 400, headers: PRIVATE });
	const file = await readHill(bucket);
	const items = applyHillAction(file.items, action);
	await writeHill(bucket, { ...file, items });
	return Response.json({ items }, { headers: PRIVATE });
};
