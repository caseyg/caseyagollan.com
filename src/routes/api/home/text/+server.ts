import type { RequestHandler } from './$types';
import { cleanTelescope } from '$lib/telescope';
import { commitHomeText, readHomeText, writeHomeText } from '$lib/server/home-text';
import { publishingConfig } from '$lib/server/publishing/config';
import { ProtocolError } from '$lib/server/publishing/auth';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/** The homepage's telescopic text as saved, for everyone: `text` is null until one is saved. */
export const GET: RequestHandler = async ({ platform }) =>
	Response.json({ text: await readHomeText(platform?.env?.PUBLISHING_STATE) }, { headers: { 'cache-control': 'public, max-age=60' } });

/** Saves it, and commits it to the content repository where publishing is on. Owner only, with the session's CSRF token. */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change the homepage text.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const body = (await request.json().catch(() => null)) as { text?: unknown } | null;
	const text = cleanTelescope(body?.text);
	if (!text) return Response.json({ error: 'The text needs at least one line, and can’t be longer than 64 KB.' }, { status: 400, headers: PRIVATE });
	if (!env?.PUBLISHING_STATE) return Response.json({ error: 'The text can’t be saved here.' }, { status: 503, headers: PRIVATE });
	try {
		await writeHomeText(env.PUBLISHING_STATE, text);
	} catch {
		return Response.json({ error: 'The text wasn’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
	// The bucket is what the site shows; the content repository keeps the history. Where publishing
	// is off (a preview) nothing is committed, and `committed` is null.
	const config = publishingConfig(env);
	let committed: boolean | null = null;
	if (config) {
		try {
			await commitHomeText(config, text);
			committed = true;
		} catch (cause) {
			console.error('Home text commit error:', cause);
			committed = false;
		}
	}
	return Response.json({ text, committed }, { headers: PRIVATE });
};
