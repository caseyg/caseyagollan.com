import type { RequestHandler } from './$types';
import { cleanTagTree } from '$lib/tag-tree';
import { commitTagTree } from '$lib/server/tag-tree';
import { ProtocolError } from '$lib/server/publishing/auth';
import { publishingConfig } from '$lib/server/publishing/config';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/**
 * Saves how the tags are organized: owner only, with the session's CSRF token. The tree is
 * committed to the content repository as `pages/tags/tags.md`, and the rebuild that follows
 * carries it to every page.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change the tags.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const body = (await request.json().catch(() => null)) as unknown;
	if (!body || typeof body !== 'object') return Response.json({ error: 'That isn’t a list of tags.' }, { status: 400, headers: PRIVATE });
	const tree = cleanTagTree(body);
	const config = publishingConfig(env ?? {});
	if (!config) return Response.json({ error: 'The tags can’t be saved here.' }, { status: 503, headers: PRIVATE });
	try {
		const commit = await commitTagTree(config, tree);
		return Response.json({ tree, commit }, { headers: PRIVATE });
	} catch (cause) {
		console.error('Tag file commit error:', cause);
		return Response.json({ error: 'The tags weren’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
};
