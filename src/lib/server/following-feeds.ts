import { SITE_URL } from '../feeds';
import { FOLLOWING_WIKI_PAGES, websiteAddress, wikiFollows, type Follow, type SiteFeed } from '../following';
import { allFollows, readFollows } from './people-follows';
import { safePublicFetch, type PublicFetcher } from './publishing/public-fetch';

/*
 * The feeds of the websites of everyone Casey follows and of the blogs on Casey's wiki, for /.well-known/following.opml. The cron
 * looks at a few websites each run until every one has been looked at, then again now and then; an
 * account Casey stops following takes its website with it once the follows are next read.
 */
const KEY = 'following/sites.json';
const DAY = 86_400_000;
/** A website is looked at again after a month if it had a feed, a fortnight if not, a day if it didn't answer. */
const AGAIN = { feed: 30 * DAY, none: 14 * DAY, failed: DAY };
/** A feed is kept through this many looks in a row that got no answer. */
const PATIENCE = 14;
const BATCH = 24;
const MAX_PAGE = 3 * 1024 * 1024;

export interface FollowingEnvironment {
	PUBLISHING_STATE?: R2Bucket;
	ASSETS?: Pick<Fetcher, 'fetch'>;
}

/** Everyone the list is made from: the accounts followed, then the blogs on the wiki pages as this build has them. */
export async function readFollowing(env: FollowingEnvironment): Promise<Follow[]> {
	const [accounts, ...pages] = await Promise.all([
		readFollows(env.PUBLISHING_STATE),
		...FOLLOWING_WIKI_PAGES.map(async (slug) => {
			const response = await env.ASSETS?.fetch(new Request(`${SITE_URL}/wiki/${slug}/page.json`));
			if (!response || response.status === 404) return [];
			if (!response.ok) throw new Error(`Wiki page ${slug} returned ${response.status}`);
			return wikiFollows(((await response.json()) as { html?: string }).html ?? '');
		})
	]);
	return [...allFollows(accounts), ...pages.flat()];
}

export async function readSiteFeeds(bucket: R2Bucket | undefined): Promise<Record<string, SiteFeed>> {
	if (!bucket) return {};
	const object = await bucket.get(KEY);
	const file = object ? ((await object.json()) as { sites?: Record<string, SiteFeed> }) : null;
	return file?.sites && typeof file.sites === 'object' ? file.sites : {};
}

const decode = (value: string) => value.replace(/&#x2f;/gi, '/').replace(/&#0?38;|&amp;/g, '&');
const attribute = (tag: string, name: string) => {
	const match = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(tag);
	return match ? decode(match[1] ?? match[2] ?? match[3]).trim() : '';
};

/** The feeds of its own that a page names in `<link rel="alternate">`, in order. */
export function pageFeeds(html: string, page: string): string[] {
	const found = new Set<string>();
	for (const [tag] of html.replace(/<!--[\s\S]*?-->/g, '').matchAll(/<link\b[^>]*>/gi)) {
		if (!/(^|\s)alternate(\s|$)/i.test(attribute(tag, 'rel')) || !/^application\/(rss\+xml|atom\+xml|feed\+json)\b/i.test(attribute(tag, 'type'))) continue;
		const href = attribute(tag, 'href');
		if (!href || /comments/i.test(href + attribute(tag, 'title'))) continue;
		try {
			const feed = new URL(href, page);
			// A profile's feed on a social network is not the website's.
			if (/^https?:$/.test(feed.protocol) && websiteAddress(feed.href)) found.add(feed.href);
		} catch {
			/* Not an address. */
		}
	}
	return [...found];
}

const headers = { 'user-agent': 'Mozilla/5.0 (compatible; feed discovery)' };
const isFeed = (body: string) => /<(rss|feed|rdf:RDF)[\s>]/i.test(body.slice(0, 5000)) || /^\s*\{[\s\S]{0,400}jsonfeed\.org/i.test(body);

/** The feed at an address, where it ended up; null when something else or nothing is there. Throws on no answer. */
async function feedAt(address: string, fetcher: PublicFetcher): Promise<string | null> {
	const response = await fetcher(address, { headers });
	if (!response.ok) {
		if (response.status === 404 || response.status === 410) return null;
		throw new Error(`Feed returned ${response.status}`);
	}
	return isFeed(await response.text()) ? response.url || address : null;
}

/** Where a feed usually is, for a website that names none. */
const USUAL = ['feed', 'feed.xml', 'rss.xml', 'atom.xml', 'index.xml'];

/**
 * A website's feed, or null for none: the first it names that is really there, else one at the
 * usual addresses. A named feed that won't answer this Worker is taken at the page's word; a guess
 * never is. Throws when neither the website nor a guess answers.
 */
export async function findFeed(website: string, fetcher: PublicFetcher): Promise<string | null> {
	let page = website;
	let failure: unknown;
	try {
		const response = await fetcher(website, { headers: { ...headers, accept: 'text/html,application/xhtml+xml' } });
		if (!response.ok) throw new Error(`Website returned ${response.status}`);
		page = response.url || website;
		if (/html/i.test(response.headers.get('content-type') ?? '')) {
			for (const feed of pageFeeds(await response.text(), page).slice(0, 3)) {
				try {
					if (await feedAt(feed, fetcher)) return feed;
				} catch {
					return feed;
				}
			}
		}
	} catch (cause) {
		failure = cause;
	}
	// A website that has become a profile somewhere has no feed of its own to guess at.
	if (websiteAddress(page)) {
		const base = new URL(page);
		base.pathname = base.pathname.replace(/\/[^/]*\.[^/]*$/, '/').replace(/\/?$/, '/');
		const guesses = await Promise.all(USUAL.map((name) => feedAt(new URL(name, base).href, fetcher).catch(() => null)));
		const feed = guesses.find((guess) => guess && websiteAddress(guess));
		if (feed) return feed;
	}
	if (failure) throw failure;
	return null;
}

const due = (site: SiteFeed | undefined, now: number) => !site || now - site.at >= (site.failed ? AGAIN.failed : site.feed ? AGAIN.feed : AGAIN.none);

export interface FeedsSync {
	looked: number;
	/** Websites still to look at. */
	remaining: number;
}

/** Looks at the next few websites that are due and keeps what they said. */
export async function syncFollowingFeeds(env: FollowingEnvironment, options: { fetcher?: PublicFetcher; now?: number; limit?: number } = {}): Promise<FeedsSync> {
	const { fetcher = (url, init) => safePublicFetch(url, init, fetch, MAX_PAGE), now = Date.now(), limit = BATCH } = options;
	const bucket = env.PUBLISHING_STATE;
	if (!bucket) return { looked: 0, remaining: 0 };
	const follows = await readFollowing(env);
	const kept = await readSiteFeeds(bucket);
	const websites = [...new Set(follows.flatMap((follow) => follow.websites ?? []))];
	const waiting = websites.filter((website) => due(kept[website], now)).sort((a, b) => (kept[a]?.at ?? 0) - (kept[b]?.at ?? 0));
	if (!waiting.length) return { looked: 0, remaining: 0 };
	const batch = waiting.slice(0, limit);
	const looked = await Promise.all(
		batch.map(async (website): Promise<SiteFeed> => {
			try {
				const feed = await findFeed(website, fetcher);
				return { at: now, ...(feed ? { feed } : {}) };
			} catch {
				const failed = (kept[website]?.failed ?? 0) + 1;
				const feed = failed <= PATIENCE ? kept[website]?.feed : undefined;
				return { at: now, failed, ...(feed ? { feed } : {}) };
			}
		})
	);
	const sites: Record<string, SiteFeed> = {};
	for (const website of websites) if (kept[website]) sites[website] = kept[website];
	batch.forEach((website, at) => (sites[website] = looked[at]));
	await bucket.put(KEY, JSON.stringify({ sites }), { httpMetadata: { contentType: 'application/json' } });
	return { looked: batch.length, remaining: waiting.length - batch.length };
}
