import { getPostPermalink, type Post } from '../posts-types';
import { postTags } from '../posts-filter';
import { fediverseHandle, SITE_IDENTITY } from '../identity';
import { siteOf, type Identity } from '../people';
import { linkAddresses } from '../people-profile-links';
import type { SocialSnapshot } from '../social-snapshots';
import { aiLevel } from '../authorship';
import { yearWords } from './year-words';
import { countWords, plainExcerpt, type StatEntry, type StatNetwork, type StatsData } from '../post-stats';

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

/** The property that names what each answering type answers. */
const ANSWERS: Record<string, string> = { like: 'like-of', repost: 'repost-of', reply: 'in-reply-to', bookmark: 'bookmark-of' };
const OWN_SITES = new Set(['caseyagollan.com', 'cag.wiki', 'bsky.app', ...SITE_IDENTITY.profiles.map(({ href }) => siteOf(href)).filter((site): site is string => !!site)]);

function answeredAddress(post: Post): string | undefined {
	const listed = post.properties?.[ANSWERS[post.type]]?.[0];
	const address = typeof listed === 'string' ? listed : post.type === 'bookmark' ? post.bookmarkOf : post.type === 'reply' ? post.inReplyTo : undefined;
	return address || undefined;
}

/** Where an imported post was first posted, by how its `pesos-source` begins. */
const FROM: Record<string, StatEntry['f']> = { twitter: 't', mastodon: 'm', at: 'b', bluesky: 'b' };

/** How many of a post's words an AI wrote: all of them where the post says so, else the runs marked `<ai>`. */
function aiWords(post: Post, words: number): number {
	if (aiLevel(post.properties?.['ai-attribution']?.[0]) === 'slop') return words;
	if (!/<ai\b/i.test(post.content)) return 0;
	return Math.min(words, (post.content.match(/<ai\b[^>]*>[\s\S]*?<\/ai>/gi) ?? []).reduce((sum, run) => sum + countWords(run), 0));
}

const answered = (post: Post) => {
	const address = answeredAddress(post);
	return address ? siteOf(address) : undefined;
};

/** What /posts/stats/ is drawn from: one small entry per public post, and the names its tables link by. */
export function statsData(posts: Post[]): StatsData {
	const tagNames: Record<string, string> = {};
	const people: Record<string, string> = {};
	const names: Record<string, string> = {};
	const entries = posts.map((post): StatEntry => {
		// A like, or a repost with nothing added, is someone else's post brought back. A repost with words is a quote, and Casey's own.
		const words = countWords(post.content);
		const written = post.type !== 'like' && !(post.type === 'repost' && !words);
		const entry: StatEntry = { d: post.date.slice(0, 10), t: post.type, w: written ? words : 0 };
		if (!written) entry.s = 1;
		else if (post.type === 'repost' || post.properties?.['quotation-of']?.length) entry.q = 1;
		if (post.photo?.length || post.video?.length) entry.p = 1;
		// When in the day Casey posted: only Casey's own posts are read by the hour.
		const clock = /T(\d\d):(\d\d)/.exec(post.date);
		if (written && clock) entry.u = +clock[1] * 60 + +clock[2];
		if (written) {
			const from = FROM[String(post.properties?.['pesos-source']?.[0] ?? '').split(':')[0]];
			if (from) entry.f = from;
			const ai = aiWords(post, words);
			if (ai) entry.r = ai;
		}
		if (written && post.photo?.length) {
			entry.i = post.photo.length;
			const described = post.photo.filter((photo) => photo.alt?.trim()).length;
			if (described) entry.x = described;
		}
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
		if (snapshot?.author.handle && (!written || post.type === 'reply' || post.type === 'repost') && !OWN.has(snapshot.author.handle) && !OWN.has(snapshot.author.url)) {
			entry.a = snapshot.author.handle;
			people[entry.a] ??= snapshot.author.url;
			if (snapshot.author.name.trim()) names[entry.a] ??= snapshot.author.name.trim();
		} else if (!entry.a && ANSWERS[post.type]) {
			// No account is known for it: the site it is on stands for whose it is, once the owner says whose.
			const site = answered(post);
			if (site && !OWN_SITES.has(site) && !networkOf(answeredAddress(post) ?? '')) entry.o = site;
		}
		// Every site it links to, so a post that links a person's site counts for that person once the owner says whose it is.
		const linked = [...postSites(post)].filter((site) => site !== entry.o);
		if (linked.length) entry.k = linked.slice(0, MOST_SITES);
		if (written) {
			entry.h = getPostPermalink(post);
			entry.l = post.title || plainExcerpt(post.content) || undefined;
		} else if (snapshot?.html) {
			// How the liked or reposted post begins, for the owner's tooltips; `withoutPeople` drops it from the public page.
			entry.l = plainExcerpt(snapshot.html) || undefined;
		}
		return entry;
	});
	return { entries, tagNames, people, names, words: yearWords(posts.filter((post, index) => !entries[index].s)) };
}

const LINK = /https?:\/\/[^\s<>"')\]]+/g;
const MOST_LINKED = 1500;
/** A post that links more sites than this is a list of links. */
const MOST_SITES = 24;

/** What a saved post links to: in its words, as its link card, and in the post it quotes. */
const snapshotAddresses = (snapshot: SocialSnapshot): string[] => [...linkAddresses(snapshot.html ?? ''), snapshot.preview?.url ?? '', ...(snapshot.quote ? snapshotAddresses(snapshot.quote) : [])];

/** The sites one post links to: in its words, as what it answers, and in the post it likes, reposts or quotes. */
function postSites(post: Post): Set<string> {
	const sites = new Set<string>();
	for (const address of [...(post.content.match(LINK) ?? []), answeredAddress(post) ?? '', ...(post.socialSnapshots ?? []).flatMap(snapshotAddresses)]) {
		const site = address && !networkOf(address) ? siteOf(address.replace(/[.,;:!?]+$/, '')) : undefined;
		if (site && !OWN_SITES.has(site) && !site.endsWith('.caseyagollan.com')) sites.add(site);
	}
	return sites;
}

/**
 * The sites the posts link to, in their words, as what they bookmark, like, repost or answer, or
 * in the liked, reposted or quoted post itself:
 * one count per post that links there, most first. Casey's own sites and posts on the social
 * networks (whose people are known by their accounts) are left out.
 */
export function linkedSites(posts: Post[]): Identity[] {
	const counts = new Map<string, number>();
	for (const post of posts) for (const site of postSites(post)) counts.set(site, (counts.get(site) ?? 0) + 1);
	return [...counts]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, MOST_LINKED)
		.map(([site, links]): Identity => ({ id: site, label: site, href: `https://${site}`, count: 0, links }));
}
