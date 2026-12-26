import { FOLLOWING_MARKDOWN } from '$lib/data/following';
import { SITE_IDENTITY } from '$lib/identity';
import { followingOpml, parseFollowing, SOCIALSPEC_FILES, socialspecHeaders } from '$lib/socialspec';

export const prerender = true;

/** FollowSpec: the feeds Casey follows, as OPML. Rebuilt whenever the content repository changes. */
export function GET() {
	return new Response(followingOpml(parseFollowing(FOLLOWING_MARKDOWN), SITE_IDENTITY), { headers: socialspecHeaders(SOCIALSPEC_FILES.following.type) });
}
