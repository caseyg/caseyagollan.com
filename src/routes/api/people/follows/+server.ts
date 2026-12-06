import type { RequestHandler } from './$types';
import { allFollows, syncFollows } from '$lib/server/people-follows';

export const prerender = false;

/**
 * Who Casey follows on Mastodon and Bluesky, for the people editor to offer as it is typed in. Both
 * lists are public where they come from. A copy a day old is read again first (the cron does the
 * same on the live site; a preview has no cron, so the first ask fills its copy).
 */
export const GET: RequestHandler = async ({ platform }) => {
	const { file } = await syncFollows(platform?.env ?? {}).catch(() => ({ file: null }));
	return Response.json({ follows: allFollows(file), fetchedAt: file?.fetchedAt || null }, { headers: { 'cache-control': 'public, max-age=300' } });
};
