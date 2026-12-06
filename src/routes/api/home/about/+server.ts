import type { RequestHandler } from './$types';
import { cleanAbout, DEFAULT_HOME_ABOUT, type HomeAbout } from '$lib/home-about';
import { commitHomeAbout, commitMessage, readHomeAbout, writeHomeAbout } from '$lib/server/home-about';
import { publishingConfig } from '$lib/server/publishing/config';
import { ProtocolError } from '$lib/server/publishing/auth';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };
const KEYS = ['intro', 'currently', 'exploring', 'bio', 'links'] as const;

/**
 * The homepage's sections and h-card as saved, for everyone: `about` is null until something is
 * saved. The owner also gets a CSRF token to change them.
 */
export const GET: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const about = await readHomeAbout(env?.PUBLISHING_STATE);
	const session = await editorSession(request, env ?? {}).catch(() => null);
	return Response.json(
		{ about, owner: !!session && !!env?.PUBLISHING_STATE, ...(session ? { csrf: session.csrf } : {}) },
		{ headers: session ? PRIVATE : { 'cache-control': 'public, max-age=60' } }
	);
};

/**
 * Saves the parts sent (any of `intro`, `currently`, `exploring`, `bio`, `links`) over what is saved, and
 * commits the whole to the content repository where publishing is on. Owner only, with the
 * session's CSRF token.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change the homepage.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const bucket = env?.PUBLISHING_STATE;
	if (!bucket) return Response.json({ error: 'The homepage can’t be saved here.' }, { status: 503, headers: PRIVATE });
	const body = (await request.json().catch(() => null)) as Record<string, unknown> | null;
	const before = (await readHomeAbout(bucket)) ?? DEFAULT_HOME_ABOUT;
	const sent = Object.fromEntries(KEYS.filter((key) => body && key in body).map((key) => [key, body![key]]));
	const about: HomeAbout | null = cleanAbout({ ...before, ...sent });
	if (!about) return Response.json({ error: 'Each part needs some words, and every link a name and a web address.' }, { status: 400, headers: PRIVATE });
	try {
		await writeHomeAbout(bucket, about);
	} catch {
		return Response.json({ error: 'That wasn’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
	// The bucket is what the homepage shows; the content repository keeps the history and feeds
	// the next build. Where publishing is off (a preview) nothing is committed, and `committed` is null.
	const config = publishingConfig(env);
	let committed: boolean | null = null;
	if (config) {
		try {
			await commitHomeAbout(config, about, commitMessage(before, about));
			committed = true;
		} catch (cause) {
			console.error('Home about commit error:', cause);
			committed = false;
		}
	}
	return Response.json({ about, committed }, { headers: PRIVATE });
};
