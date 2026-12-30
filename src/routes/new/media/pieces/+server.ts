import type { RequestHandler } from './$types';
import { ProtocolError } from '$lib/server/publishing/auth';
import { publishingConfig } from '$lib/server/publishing/config';
import { createPiecesHandler } from '$lib/server/publishing/media-pieces';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

/** Large videos from the site's own editors, a piece at a time, authorized by the owner session. */
const handle: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env ?? {};
	try { await validateEditorSubmission(request, await editorSession(request, env), request.headers.get('x-csrf-token')); }
	catch (cause) { if (cause instanceof ProtocolError) return Response.json({ error: cause.code, error_description: cause.message }, { status: cause.status }); throw cause; }
	const config = publishingConfig(env);
	return createPiecesHandler(config, config?.mediaBucket)(request);
};

export const POST = handle;
export const PUT = handle;
export const DELETE = handle;
