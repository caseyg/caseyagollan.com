import type { RequestHandler } from './$types';
import { addHomePicture, deleteHomePicture, readHomePictures } from '$lib/server/home-text';
import { ProtocolError } from '$lib/server/publishing/auth';
import type { PublishingConfig } from '$lib/server/publishing/micropub';
import { storeMedia } from '$lib/server/publishing/media';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };
const refuse = (cause: unknown) => {
	if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
	throw cause;
};

/** The pictures added through the homepage text's editor. Owner only. */
export const GET: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to see the pictures.' }, { status: 401, headers: PRIVATE });
	return Response.json({ pictures: await readHomePictures(env?.PUBLISHING_STATE) }, { headers: PRIVATE });
};

/**
 * Keeps a picture for the homepage text with the site's media (the files bucket), notes it in the
 * editor's list, and answers its address in `Location` and the list. Owner only, with the
 * session's CSRF token. It asks for the buckets alone, not for publishing, so a signed-in branch
 * preview keeps pictures too.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to add pictures.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
		if (!env?.PUBLISHING_MEDIA || !env.PUBLISHING_STATE) throw new ProtocolError(503, 'temporarily_unavailable', 'Pictures can’t be kept here.');
		const file = (await request.formData()).get('file');
		if (!(file instanceof File) || !file.type.toLowerCase().startsWith('image/')) throw new ProtocolError(415, 'invalid_request', 'That isn’t a picture.');
		const config = { me: env.PUBLISHING_ME ?? new URL(request.url).origin, mediaBaseUrl: env.PUBLISHING_MEDIA_BASE_URL } as PublishingConfig;
		const url = await storeMedia(config, env.PUBLISHING_MEDIA, file, {}, request.url);
		const pictures = await addHomePicture(env.PUBLISHING_STATE, { url, name: file.name.slice(0, 200), added: new Date().toISOString() });
		return Response.json({ url, pictures }, { status: 201, headers: { ...PRIVATE, Location: url } });
	} catch (cause) {
		return refuse(cause);
	}
};

/** Deletes one of those pictures from the files bucket, for good. Owner only, with the CSRF token. */
export const DELETE: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to delete pictures.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
		if (!env?.PUBLISHING_MEDIA || !env.PUBLISHING_STATE) throw new ProtocolError(503, 'temporarily_unavailable', 'Pictures can’t be deleted here.');
		const body = (await request.json().catch(() => null)) as { url?: unknown } | null;
		const pictures = typeof body?.url === 'string' ? await deleteHomePicture(env.PUBLISHING_STATE, env.PUBLISHING_MEDIA, body.url) : null;
		if (!pictures) throw new ProtocolError(404, 'invalid_request', 'That picture isn’t one added here.');
		return Response.json({ pictures }, { headers: PRIVATE });
	} catch (cause) {
		return refuse(cause);
	}
};
