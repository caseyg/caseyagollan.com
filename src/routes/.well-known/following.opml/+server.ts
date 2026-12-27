import type { RequestHandler } from './$types';
import { FOLLOWING_MARKDOWN } from '$lib/data/following';
import { followingEntries } from '$lib/following';
import { SITE_IDENTITY } from '$lib/identity';
import { EMPTY_PEOPLE } from '$lib/people';
import { readFollowing, readSiteFeeds } from '$lib/server/following-feeds';
import { readPeople } from '$lib/server/people';
import { followingOpml, parseFollowing, SOCIALSPEC_FILES, socialspecHeaders } from '$lib/socialspec';

export const prerender = false;

/**
 * FollowSpec: the feeds of everyone Casey follows on Mastodon and Bluesky and of the blogs on
 * Casey's wiki, with what Casey wrote by hand, as OPML. Public: `followingEntries` lets no account
 * or site through that is only in a person's group.
 */
export const GET: RequestHandler = async ({ platform }) => {
	const env = platform?.env ?? {};
	const bucket = env.PUBLISHING_STATE;
	const [follows, sites, people] = await Promise.all([readFollowing(env), readSiteFeeds(bucket), readPeople(bucket)]);
	const entries = followingEntries(parseFollowing(FOLLOWING_MARKDOWN), follows, sites, people ?? EMPTY_PEOPLE);
	return new Response(followingOpml(entries, SITE_IDENTITY), { headers: socialspecHeaders(SOCIALSPEC_FILES.following.type) });
};
