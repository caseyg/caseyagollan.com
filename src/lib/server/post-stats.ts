import { getPostPermalink, type Post } from '../posts-types';
import { postTags } from '../posts-filter';
import { fediverseHandle, SITE_IDENTITY } from '../identity';
import { countWords, isWritten, plainExcerpt, type StatEntry, type StatNetwork, type StatsData } from '../post-stats';

const NETWORK_HOSTS: Record<string, StatNetwork> = { 'bsky.app': 'bluesky' };

/** Where a copy of the post lives. Any host that isn't Bluesky's is a Mastodon-style server. */
function networkOf(address: string): StatNetwork | undefined {
	try {
		const { hostname, pathname } = new URL(address);
		return NETWORK_HOSTS[hostname] ?? (/^\/@[^/]+\/\d+/.test(pathname) ? 'mastodon' : undefined);
	} catch {
		return undefined;
	}
}

/** Casey's own accounts: a like or repost of one's own post is not a person answered. */
const OWN = new Set([fediverseHandle(), ...SITE_IDENTITY.profiles.map(({ href }) => href)]);

/** What /posts/stats/ is drawn from: one small entry per public post, and the names its tables link by. */
export function statsData(posts: Post[]): StatsData {
	const tagNames: Record<string, string> = {};
	const people: Record<string, string> = {};
	const entries = posts.map((post): StatEntry => {
		const written = isWritten(post.type);
		const entry: StatEntry = { d: post.date.slice(0, 10), t: post.type, w: written ? countWords(post.content) : 0 };
		if (post.photo?.length || post.video?.length) entry.p = 1;
		const snapshot = post.socialSnapshots?.[0];
		const networks = new Set<StatNetwork>();
		for (const copy of post.syndication ?? []) {
			const network = networkOf(copy);
			if (network) networks.add(network);
		}
		if (!written && snapshot) networks.add(snapshot.platform);
		if (networks.size) entry.n = [...networks].sort();
		const tags = [...new Set(postTags(post).map((tag) => tag.toLowerCase()))];
		if (tags.length) {
			entry.g = tags;
			for (const tag of postTags(post)) tagNames[tag.toLowerCase()] ??= tag;
		}
		// Whose post was liked, reposted or answered. A written note's snapshot is something it quotes, not a person answered.
		if (snapshot?.author.handle && (!written || post.type === 'reply') && !OWN.has(snapshot.author.handle) && !OWN.has(snapshot.author.url)) {
			entry.a = snapshot.author.handle;
			people[entry.a] ??= snapshot.author.url;
		}
		if (written) {
			entry.h = getPostPermalink(post);
			entry.l = post.title || plainExcerpt(post.content) || undefined;
		}
		return entry;
	});
	return { entries, tagNames, people };
}
