import { personIndex, siteOf, type Identity, type PeopleMap } from './people';
import type { FollowedFeed, FollowingGroup } from './socialspec';

/*
 * The public Following list, put together from the accounts Casey follows on Mastodon and Bluesky,
 * the blogs and newsletters linked on Casey's wiki, the feeds found on those websites, the people
 * Casey grouped, and the list Casey writes by hand. Pure; `src/lib/server/following-feeds.ts` finds the feeds and keeps them.
 */

/** An account Casey follows, with the websites it says are its own. */
export interface Follow extends Identity {
	websites?: string[];
	/** On a wiki page: what the blog and its author are called, to match someone already followed. */
	names?: string[];
}

/** The wiki pages that list blogs and newsletters Casey follows. */
export const FOLLOWING_WIKI_PAGES = ['blogroll', 'newsletters'];

/** What was found at a website. */
export interface SiteFeed {
	/** When it was last looked at, in milliseconds. */
	at: number;
	/** The feed it names, if any. */
	feed?: string;
	/** Looks in a row that got no answer. */
	failed?: number;
}

/** A heading in the hand-written list whose feeds are left out, wherever else they come from. */
const HIDDEN = /^(hidden|hide)$/i;
/** Bluesky handles that are given out by a service, so there is no website of the person's behind them. */
const GIVEN_HANDLES = /\.(bsky\.social|bsky\.team|brid\.gy|myatproto\.social|blacksky\.app|blacksky\.team)$/i;
/** Services where a page is a profile, not a website. */
const PROFILE_HOSTS = /(^|\.)(bsky\.app|blacksky\.community|threads\.(net|com)|facebook\.com|tiktok\.com|patreon\.com|ko-fi\.com|linktr\.ee|keyoxide\.org|orcid\.org|pronouns\.page|wikipedia\.org|web\.archive\.org|codepen\.io|bit\.ly|t\.co|bookwyrm\.social|amazon\.com|goodreads\.com|discord\.gg|t\.me|signal\.me|matrix\.to)$/i;
/** Someone's page on an organization's site, whose feed would be the organization's. */
const STAFF_PAGE = /\/(people|person|team|meet-the-team|our-team|staff|authors?|faculty|profiles?|users?)(\/|$)/i;
/** What people call the profile field that holds their website. */
const WEBSITE_FIELD = /\b(web|website|site|blog|weblog|home|homepage|www|portfolio|newsletter|personal)\b|🌐|🏠/iu;
const MAX_WEBSITES = 3;

/** An address as a website to look for a feed on, or undefined for a profile page or a shared host. */
export function websiteAddress(address: string): string | undefined {
	try {
		const url = new URL(address);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
		const site = siteOf(url.href);
		// A host many people share is known by its folder; those pages are profiles.
		if (!site || site.includes('/') || PROFILE_HOSTS.test(url.hostname) || /^\/@/.test(url.pathname) || STAFF_PAGE.test(url.pathname)) return undefined;
		url.protocol = 'https:';
		url.hash = '';
		url.search = '';
		return url.href;
	} catch {
		return undefined;
	}
}

/** The website behind a Bluesky handle that is a domain of its owner's. */
export function blueskyWebsites(handle: string): string[] {
	const site = GIVEN_HANDLES.test(handle) ? undefined : websiteAddress(`https://${handle}/`);
	return site ? [site] : [];
}

/** A Mastodon profile's own websites: the fields the server checked link back, and those named as a website. */
export function mastodonWebsites(fields: unknown): string[] {
	const found = new Set<string>();
	for (const field of Array.isArray(fields) ? (fields as { name?: unknown; value?: unknown; verified_at?: unknown }[]) : []) {
		if (typeof field?.value !== 'string' || !(field.verified_at || (typeof field.name === 'string' && WEBSITE_FIELD.test(field.name)))) continue;
		const href = /href="([^"]+)"/i.exec(field.value)?.[1].replace(/&amp;/g, '&');
		const site = href && websiteAddress(href);
		if (site && found.size < MAX_WEBSITES) found.add(site);
	}
	return [...found];
}

const text = (html: string) =>
	html
		.replace(/<[^>]+>/g, '')
		.replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
		.replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
		.replace(/&quot;/g, '"')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&')
		.replace(/\s+/g, ' ')
		.trim();

/**
 * The blogs a rendered wiki page lists: each paragraph or list item that opens with a link out,
 * written `[Blog](address) (Author)`. A name with no link has no address to look for a feed on.
 */
export function wikiFollows(html: string): Follow[] {
	const found: Follow[] = [];
	for (const [, , inner] of html.matchAll(/<(p|li)\b[^>]*>([\s\S]*?)<\/\1>/gi)) {
		const link = /^\s*(?:<p>)?\s*<a\b[^>]*\bhref="([^"]+)"[^>]*>([\s\S]*?)<\/a>([\s\S]*)$/i.exec(inner);
		const site = link && websiteAddress(text(link[1]));
		const title = link && text(link[2]);
		if (!site || !title) continue;
		const author = /^\(([^)]+)\)/.exec(text(link[3]))?.[1];
		found.push({ id: `wiki:${site}`, label: title, name: author ? `${title} (${author})` : title, count: 0, websites: [site], names: [title, ...(author ? [author] : [])] });
	}
	return found;
}

/** The same address however it is written: with www or without, with a last slash or without. */
const addressKey = (address: string) => address.toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');

const displayName = (follow: Follow) =>
	(follow.name ?? '')
		.replace(/:[a-z0-9_]+:/gi, '')
		.replace(/[\p{Extended_Pictographic}\u200d\ufe0f]/gu, '')
		.replace(/\s+/g, ' ')
		.trim() || follow.label.replace(/^@/, '');

/**
 * The whole list. Feeds written by hand come first, under their headings and names, and win over
 * the same feed or website found through an account; feeds under a `## Hidden` heading are never
 * listed. Then everyone followed who has a feed, by name: accounts Casey grouped as one person are
 * one entry under the name Casey gave, with each of their feeds inside when there are several. A
 * blog on the wiki that is, or is by, someone already listed goes in with them.
 *
 * The grouping only joins and names accounts Casey follows. The list is public, so an account or
 * site that a group holds and Casey doesn't follow must never appear in it.
 */
export function followingEntries(written: FollowingGroup[], follows: Follow[], sites: Record<string, SiteFeed>, people: PeopleMap): FollowingGroup[] {
	const shown = written.filter((group) => !HIDDEN.test(group.title));
	const taken = new Set(written.flatMap((group) => group.feeds.flatMap((feed) => [feed.xmlUrl, feed.htmlUrl ?? ''])).filter(Boolean).map(addressKey));
	const persons = personIndex(people);
	const entries = new Map<string, { name: string; feeds: FollowedFeed[] }>();
	/** Whose entry a name already has, so a blog on the wiki joins its author's. */
	const named = new Map<string, string>();
	const nameKey = (name: string) => name.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]/gu, '');
	// Grouped accounts first, so a feed two accounts share goes to the person Casey named.
	const rank = (follow: Follow) => (follow.names ? 2 : persons.has(follow.id) ? 0 : 1);
	const ordered = [...follows].sort((a, b) => rank(a) - rank(b));
	for (const follow of ordered) {
		const person = persons.get(follow.id);
		for (const website of follow.websites ?? []) {
			const feed = sites[website]?.feed;
			if (!feed || taken.has(addressKey(feed)) || taken.has(addressKey(website))) continue;
			taken.add(addressKey(feed));
			const known = follow.names?.map((name) => named.get(nameKey(name))).find(Boolean);
			const key = person ? `person:${person.id}` : (known ?? follow.id);
			const entry = entries.get(key) ?? { name: person?.name ?? displayName(follow), feeds: [] };
			entry.feeds.push({ text: entry.name, xmlUrl: feed, htmlUrl: website });
			entries.set(key, entry);
			if (!follow.names) named.set(nameKey(entry.name), key);
		}
	}
	const found = [...entries.values()].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
	return [
		...shown,
		...found.map(({ name, feeds }) =>
			feeds.length === 1 ? { title: '', feeds } : { title: name, feeds: feeds.map((feed) => ({ ...feed, text: `${name} (${siteOf(feed.htmlUrl!)})` })) }
		)
	];
}
