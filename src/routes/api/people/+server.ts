import type { RequestHandler } from './$types';
import { cleanPeopleMap, EMPTY_PEOPLE, publicPeople } from '$lib/people';
import { commitPeople, readPeople, writePeople } from '$lib/server/people';
import { publishingConfig } from '$lib/server/publishing/config';
import { ProtocolError } from '$lib/server/publishing/auth';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/** The people as grouped, for everyone: the stats pages count each group as one person. */
export const GET: RequestHandler = async ({ platform }) =>
	Response.json(publicPeople((await readPeople(platform?.env?.PUBLISHING_STATE)) ?? EMPTY_PEOPLE), { headers: { 'cache-control': 'public, max-age=60' } });

/** Saves the groups, and commits them to the content repository where publishing is on. Owner only, with the session's CSRF token. */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change the people.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const body = (await request.json().catch(() => null)) as unknown;
	if (!body || typeof body !== 'object') return Response.json({ error: 'That isn’t a list of people.' }, { status: 400, headers: PRIVATE });
	const map = cleanPeopleMap(body);
	if (!env?.PUBLISHING_STATE) return Response.json({ error: 'The people can’t be saved here.' }, { status: 503, headers: PRIVATE });
	try {
		await writePeople(env.PUBLISHING_STATE, map);
	} catch {
		return Response.json({ error: 'The people weren’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
	}
	// The bucket is what the site shows; the content repository keeps the history. Where publishing
	// is off (a preview) nothing is committed, and `committed` is null.
	const config = publishingConfig(env);
	let committed: boolean | null = null;
	if (config) {
		try {
			await commitPeople(config, map);
			committed = true;
		} catch (cause) {
			console.error('People commit error:', cause);
			committed = false;
		}
	}
	return Response.json({ map, committed }, { headers: PRIVATE });
};
