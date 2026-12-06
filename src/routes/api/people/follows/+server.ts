import type { RequestHandler } from './$types';
import { peopleViewer } from '$lib/server/people-access';
import { allFollows, syncFollows } from '$lib/server/people-follows';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/**
 * Who Casey follows on Mastodon and Bluesky, for the people editor to offer as it is typed in:
 * the owner's alone, like the rest of the people. A copy a day old is read again first (the cron
 * does the same on the live site; a preview has no cron, so the first ask fills its copy).
 */
export const GET: RequestHandler = async ({ request, platform, url }) => {
	if (!(await peopleViewer(request, platform?.env, url)).allowed) return Response.json({ error: 'Sign in to see the people.' }, { status: 401, headers: PRIVATE });
	const { file } = await syncFollows(platform?.env ?? {}).catch(() => ({ file: null }));
	return Response.json({ follows: allFollows(file), fetchedAt: file?.fetchedAt || null }, { headers: PRIVATE });
};
