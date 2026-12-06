import { siteOf } from './people';

/*
 * The sites a person names in their own profile: links, addresses and bare domains in a Bluesky
 * description or a Mastodon bio and its fields. A domain written with an @ in front is somebody's
 * handle, not their site, and is left out.
 */

const TAGS = /<[^>]+>/g;
const HREF = /href="([^"]+)"/gi;
const WORD = /(^|[^@\w./-])((?:https?:\/\/)?(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}(?:\/[^\s<>"')\]]*)?)/gi;
/** Endings that read as a domain but are a file or a sentence run together. */
const NOT_TLD = new Set(['png', 'jpg', 'jpeg', 'gif', 'svg', 'pdf', 'html', 'htm', 'js', 'css', 'md', 'txt', 'zip']);
const MAX_SITES = 12;
/** Hosts whose `/@name` pages are not Mastodon accounts. */
const SHARED_AT = new Set(['medium.com', 'youtube.com', 'threads.net', 'threads.com', 'tiktok.com', 'github.com']);

const decode = (text: string) => text.replace(/&amp;/g, '&').replace(/&#39;|&apos;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>');

/** A Mastodon mention or hashtag is a link too, to a server and not to a site of the person's. */
const withoutMentions = (html: string) => html.replace(/<a\b[^>]*class="[^"]*\b(?:mention|hashtag)\b[^"]*"[^>]*>.*?<\/a>/gis, ' ');

/** The addresses a post's HTML links to, mentions and hashtags aside. */
export function linkAddresses(html: string): string[] {
	return [...withoutMentions(html).matchAll(HREF)].map((match) => decode(match[1])).filter((address) => !/^https?:\/\/[^/]+\/(?:@|tags\/|hashtag\/|profile\/)/i.test(address));
}

/** A link to another account of theirs, as its handle: a Mastodon profile page or a Bluesky one. */
function accountOf(address: string): string | undefined {
	try {
		const url = new URL(address);
		const host = url.hostname.toLowerCase().replace(/^www\./, '');
		const [first, second, more] = url.pathname.split('/').filter(Boolean);
		if (host === 'bsky.app' && first === 'profile' && second?.includes('.') && !more) return `@${second.toLowerCase()}`;
		if (/^@[\w.-]+$/.test(first ?? '') && !second && !SHARED_AT.has(host)) return `${first.toLowerCase()}@${host}`;
	} catch {
		/* Not an address. */
	}
	return undefined;
}

/** Sites and other accounts named in plain text or HTML, as members (`example.com`, `github.com/name`, `@name@server`), in the order found. */
export function profileSites(...texts: (string | undefined | null)[]): string[] {
	const found = new Set<string>();
	const add = (address: string) => {
		const whole = /^https?:\/\//i.test(address) ? address : `https://${address}`;
		const site = accountOf(whole) ?? siteOf(whole);
		if (!site || found.size >= MAX_SITES) return;
		const ending = site.split('/')[0].split('.').pop() ?? '';
		if (!NOT_TLD.has(ending)) found.add(site);
	};
	for (const text of texts) {
		if (!text) continue;
		const html = withoutMentions(text);
		for (const match of html.matchAll(HREF)) add(decode(match[1]));
		const plain = decode(html.replace(TAGS, ' '));
		for (const match of plain.matchAll(WORD)) add(match[2].replace(/[.,;:!?]+$/, ''));
	}
	return [...found];
}

/** What is kept of one account's profile. */
export interface ProfileLinks {
	/** Sites the profile names. */
	sites: string[];
	/** Those the network checked link back (Mastodon's green tick). */
	own?: string[];
	/** When it was read, in milliseconds. */
	at: number;
}
