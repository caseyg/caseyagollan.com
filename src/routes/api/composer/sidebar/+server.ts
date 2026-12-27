import type { RequestHandler } from './$types';
import { MAX_PINS, pinPath, withoutPin, withPin } from '$lib/composer-pins';
import { getAllPosts } from '$lib/posts';
import { allDrafts } from '$lib/server/all-drafts';
import { pinnable, pinnedPost, readPins, writePins } from '$lib/server/composer-pins';
import { ProtocolError } from '$lib/server/publishing/auth';
import { publishingConfig } from '$lib/server/publishing/config';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';
import { ownerSeries, readTagOutlines } from '$lib/server/tag-outline';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };

/**
 * What the composers show beside the writing, for the signed-in owner: the posts pinned there and
 * every series as its outline stands in the content repository now, drafts with their current
 * titles and their editors' addresses. The page picks the series the post belongs to, by its tags as they are typed.
 */
export const GET: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to write.' }, { status: 401, headers: PRIVATE });
	const [posts, pins, outlines, drafts] = await Promise.all([
		getAllPosts(),
		readPins(env?.PUBLISHING_STATE).catch((cause) => {
			console.error('Composer pins read error:', cause);
			return null;
		}),
		readTagOutlines(publishingConfig(env)),
		allDrafts(env)
	]);
	return Response.json(
		{
			csrf: session.csrf,
			pins: (pins ?? []).map((path) => pinnedPost(path, posts)),
			...(pins ? {} : { error: 'The pinned posts could not be read.' }),
			series: ownerSeries(outlines, posts, drafts.composer, drafts.content)
		},
		{ headers: PRIVATE }
	);
};

/** Pins a post beside the composers or takes one off: `{ action: 'pin' | 'unpin', href }`. Owner only, with the session's CSRF token. */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const bucket = env?.PUBLISHING_STATE;
	if (!bucket) return Response.json({ error: 'Pins can’t be saved here.' }, { status: 503, headers: PRIVATE });
	const body = ((await request.json().catch(() => null)) ?? {}) as Record<string, unknown>;
	if (body.action !== 'pin' && body.action !== 'unpin') return Response.json({ error: 'Pin or unpin a post.' }, { status: 400, headers: PRIVATE });
	const posts = await getAllPosts();
	const path = body.action === 'pin' ? pinnable(body.href, posts) : pinPath(body.href);
	if (!path) return Response.json({ error: 'That post wasn’t found.' }, { status: 404, headers: PRIVATE });
	try {
		const before = await readPins(bucket);
		if (body.action === 'pin' && !before.includes(path) && before.length >= MAX_PINS) return Response.json({ error: `Only ${MAX_PINS} posts can be pinned.` }, { status: 422, headers: PRIVATE });
		const pins = body.action === 'pin' ? withPin(before, path) : withoutPin(before, path);
		await writePins(bucket, pins);
		return Response.json({ pins: pins.map((pin) => pinnedPost(pin, posts)) }, { headers: PRIVATE });
	} catch (cause) {
		console.error('Composer pins write error:', cause);
		return Response.json({ error: 'The change wasn’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
};
