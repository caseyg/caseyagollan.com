import type { RequestHandler } from './$types';
import { isPostFormat } from '$lib/posting-settings';
import { ProtocolError } from '$lib/server/publishing/auth';
import { readPostingSettings, writePostingSettings } from '$lib/server/publishing/posting-settings';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/** The owner's posting settings: the format new posts start in. */
export const GET: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to see the posting settings.' }, { status: 401, headers: PRIVATE });
	return Response.json(await readPostingSettings(env?.PUBLISHING_STATE), { headers: PRIVATE });
};

/** Changes them. Owner only, with the session's CSRF token. */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const body = (await request.json().catch(() => null)) as { format?: unknown } | null;
	if (!isPostFormat(body?.format)) return Response.json({ error: 'Choose Markdown, plain text or HTML.' }, { status: 400, headers: PRIVATE });
	if (!env?.PUBLISHING_STATE) return Response.json({ error: 'Settings can’t be saved here.' }, { status: 503, headers: PRIVATE });
	const settings = { format: body.format };
	try {
		await writePostingSettings(env.PUBLISHING_STATE, settings);
	} catch {
		return Response.json({ error: 'The change wasn’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
	return Response.json(settings, { headers: PRIVATE });
};
