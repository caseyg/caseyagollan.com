import type { RequestHandler } from './$types';
import { cleanGraph } from '$lib/graph-markdown';
import { readCuration, summarizePage, writeCuration } from '$lib/server/graph-curation';
import { httpUrl } from '$lib/graph-curation';
import { commitGraph, readGraph, withoutSaved, writeGraph } from '$lib/server/home-graph';
import { ProtocolError } from '$lib/server/publishing/auth';
import { publishingConfig } from '$lib/server/publishing/config';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';
import { warmScreenshot } from '$lib/server/screenshot';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/** The homepage graph as last saved, for everyone: `graph` is null until one is saved. */
export const GET: RequestHandler = async ({ platform, url }) =>
	Response.json({ graph: await readGraph(platform?.env?.PUBLISHING_STATE) }, { headers: url.searchParams.has('owner') ? PRIVATE : { 'cache-control': 'public, max-age=60' } });

/**
 * Owner only, with the session's CSRF token. `{ markdown, base }` saves the file: here at once,
 * and as a commit to the content repository where publishing is on. `{ url }` names a page for a
 * link node and warms its screenshot, saving nothing.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change the homepage graph.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const body = (await request.json().catch(() => null)) as { markdown?: unknown; base?: unknown; url?: unknown } | null;

	if (body?.url !== undefined) {
		const url = httpUrl(body.url);
		if (!url) return Response.json({ error: 'That isn’t a web address.' }, { status: 400, headers: PRIVATE });
		const [page] = await Promise.all([summarizePage(url), warmScreenshot(env ?? {}, url).catch(() => false)]);
		return Response.json({ source: page.source }, { headers: PRIVATE });
	}

	const markdown = cleanGraph(body?.markdown);
	if (!markdown) return Response.json({ error: 'The graph needs at least one topic, and can’t be longer than 64 KB.' }, { status: 400, headers: PRIVATE });
	const bucket = env?.PUBLISHING_STATE;
	if (!bucket) return Response.json({ error: 'The graph can’t be saved here.' }, { status: 503, headers: PRIVATE });
	let graph;
	try {
		graph = await writeGraph(bucket, markdown, typeof body?.base === 'string' ? body.base : undefined);
		const curation = await readCuration(bucket);
		const rest = withoutSaved(curation, markdown);
		if (JSON.stringify(rest) !== JSON.stringify(curation)) await writeCuration(bucket, rest);
	} catch {
		return Response.json({ error: 'The graph wasn’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}

	// The site has it now; GitHub is where the next build reads it from.
	const config = publishingConfig(env ?? {});
	if (!config) return Response.json({ graph, github: 'off' }, { headers: PRIVATE });
	try {
		const commit = await commitGraph(config, markdown);
		return Response.json({ graph, github: 'saved', commit }, { headers: PRIVATE });
	} catch (cause) {
		console.error('Home graph commit error:', cause);
		return Response.json({ graph, github: 'failed' }, { headers: PRIVATE });
	}
};
