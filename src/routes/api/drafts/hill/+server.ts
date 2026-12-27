import type { RequestHandler } from './$types';
import { applyHillAction, parseHillAction, publicDots, type HillItem } from '$lib/draft-hill';
import { outlineFor, refFromHillKey, seriesHillItems, showOutlinedDrafts } from '$lib/tag-outline';
import { tagSpeller } from '$lib/tag-tree';
import { TAG_TREE } from '$lib/data/tag-tree';
import { TAG_OUTLINES } from '$lib/data/tag-outlines';
import { HILL_FRESH_MS, readHill, refreshHill, writeHill } from '$lib/server/draft-hill';
import { ProtocolError } from '$lib/server/publishing/auth';
import { draftStore } from '$lib/server/publishing/composer-route';
import { publishingConfig } from '$lib/server/publishing/config';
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
	if (bucket && !file.outlinesShown && file.items.length) {
		file = { ...file, items: showOutlinedDrafts(file.items, TAG_OUTLINES), outlinesShown: true };
		await writeHill(bucket, file);
	}
	const session = await editorSession(request, env ?? {}).catch(() => null);
	// `?tag=` narrows the hill to one series: the drafts on that tag's outline, shown or hidden as on the main hill.
	const tag = url.searchParams.get('tag');
	const shown = tag === null ? (items: HillItem[]) => items : (items: HillItem[]) => seriesHillItems(items, outlineFor(TAG_OUTLINES, tag, tagSpeller(TAG_TREE)));
	// A series' dots carry their outline refs, already public in the outlines file, so its lines can show how far each draft is.
	const dots = (items: HillItem[]) => (tag === null ? publicDots(items) : items.filter((item) => !item.hidden).map((item) => ({ x: item.x, title: item.title, ref: refFromHillKey(item.key) })));
	if (!session) return Response.json({ dots: dots(shown(file.items)) }, { headers: PUBLIC });

	let error: string | undefined;
	const config = publishingConfig(env);
	if (config && bucket && (url.searchParams.has('fresh') || Date.now() - file.listed > HILL_FRESH_MS)) {
		const store = draftStore(env);
		const before = JSON.stringify(file.items);
		({ file, error } = await refreshHill(file, { composer: store ? () => store.list() : undefined, content: () => listContentDrafts(config, fetch, bundledDraftPaths()) }));
		if (!error || JSON.stringify(file.items) !== before) await writeHill(bucket, file);
	}
	return Response.json({ owner: true, canSave: !!bucket, csrf: session.csrf, items: shown(file.items), ...(error ? { error } : {}) }, { headers: PRIVATE });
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

