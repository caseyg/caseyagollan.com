import type { HomeAbout } from './home-about';
import type { SiteIdentity } from './identity';

/*
 * SocialSpec (socialspec.org): three plain files at well-known addresses that let a feed reader
 * show a site as a profile, with a Following tab, an About tab and contact buttons.
 *
 * - FollowSpec: /.well-known/following.opml, the feeds of everyone Casey follows on Mastodon and
 *   Bluesky (`following.ts`) and those written in the content repository's
 *   pages/following/following.md.
 * - AboutSpec: /.well-known/about.md, the homepage's About Casey, Currently and Exploring in
 *   Markdown, with the bio as the `summary`.
 * - ContactSpec: /.well-known/contact.vcf, the h-card as a vCard.
 *
 * Each is served with `Access-Control-Allow-Origin: *` (SOCIALSPEC_HEADERS), as the specs ask.
 */

export const SOCIALSPEC_FILES = {
	following: { path: '/.well-known/following.opml', type: 'text/x-opml; charset=utf-8' },
	about: { path: '/.well-known/about.md', type: 'text/markdown; charset=utf-8' },
	contact: { path: '/.well-known/contact.vcf', type: 'text/vcard; charset=utf-8' }
} as const;

/** One followed feed. */
export interface FollowedFeed {
	/** The name shown for it. */
	text: string;
	/** The feed itself. */
	xmlUrl: string;
	/** The website the feed comes from, when the list names one. */
	htmlUrl?: string;
}

/** Feeds under one heading of the list, or one person's; the title is empty for feeds that stand alone. */
export interface FollowingGroup {
	title: string;
	feeds: FollowedFeed[];
}

const webAddress = (value: string): string | undefined => {
	try {
		const url = new URL(value.trim());
		return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : undefined;
	} catch {
		return undefined;
	}
};

/**
 * Reads the Following list, a Markdown file Casey edits: one feed per list item, written
 * `- [Name](https://site/) <https://site/feed.xml>`. The first link is the name and website, the
 * address in angle brackets (or a second link) is the feed; an item with one address takes it as
 * the feed. `## Headings` group the feeds that follow them. Anything else is passed over.
 */
export function parseFollowing(markdown: string): FollowingGroup[] {
	const body = markdown.replace(/\r\n?/g, '\n').replace(/^---\n[\s\S]*?\n---\n/, '');
	const groups: FollowingGroup[] = [{ title: '', feeds: [] }];
	for (const line of body.split('\n')) {
		const heading = /^#{1,6}\s+(.+?)\s*#*\s*$/.exec(line);
		if (heading) {
			groups.push({ title: heading[1], feeds: [] });
			continue;
		}
		const item = /^\s*[-*+]\s+(.*)$/.exec(line)?.[1];
		if (!item) continue;
		const named = /\[([^\]]+)\]\(([^)\s]+)\)/.exec(item);
		const addresses = [...item.matchAll(/<([^>\s]+)>|\]\(([^)\s]+)\)|(?:^|\s)(https?:\/\/\S+)/g)]
			.map((match) => webAddress(match[1] ?? match[2] ?? match[3]))
			.filter((address): address is string => Boolean(address));
		const unique = [...new Set(addresses)];
		if (!unique.length) continue;
		const xmlUrl = unique.at(-1)!;
		const htmlUrl = unique.length > 1 ? unique[0] : undefined;
		const text = (named?.[1] ?? new URL(htmlUrl ?? xmlUrl).hostname).replace(/\s+/g, ' ').trim();
		groups.at(-1)!.feeds.push({ text, xmlUrl, ...(htmlUrl ? { htmlUrl } : {}) });
	}
	return groups.filter((group) => group.feeds.length);
}

const xml = (value: string) => value.replace(/[\u0000-\u001f]/g, ' ').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const outline = (feed: FollowedFeed, indent: string) =>
	`${indent}<outline type="rss" text="${xml(feed.text)}" title="${xml(feed.text)}" xmlUrl="${xml(feed.xmlUrl)}"${feed.htmlUrl ? ` htmlUrl="${xml(feed.htmlUrl)}"` : ''}/>`;

/** The Following list as OPML 2.0. Feeds under a heading sit in an outline named for it. */
export function followingOpml(groups: FollowingGroup[], identity: SiteIdentity): string {
	const body = groups.flatMap((group) =>
		group.title
			? [`\t\t<outline text="${xml(group.title)}" title="${xml(group.title)}">`, ...group.feeds.map((feed) => outline(feed, '\t\t\t')), '\t\t</outline>']
			: group.feeds.map((feed) => outline(feed, '\t\t'))
	);
	return [
		'<?xml version="1.0" encoding="UTF-8"?>',
		'<opml version="2.0">',
		'\t<head>',
		`\t\t<title>${xml(identity.name)} follows</title>`,
		`\t\t<ownerName>${xml(identity.name)}</ownerName>`,
		`\t\t<ownerId>${xml(identity.url)}</ownerId>`,
		'\t\t<docs>https://opml.org/spec2.opml</docs>',
		'\t</head>',
		'\t<body>',
		...body,
		'\t</body>',
		'</opml>',
		''
	].join('\n');
}

const yamlString = (value: string) => JSON.stringify(value);

/**
 * The homepage's own words as AboutSpec's about.md: the bio as the `summary`, then About Casey,
 * Currently and Exploring under their headings, and the profile links last.
 */
export function aboutMarkdown(about: HomeAbout): string {
	const links = about.links.map((link) => `- [${link.label.replace(/[[\]]/g, '')}](${link.href})`).join('\n');
	return [
		'---',
		`summary: ${yamlString(about.bio)}`,
		'---',
		'',
		'## About Casey',
		'',
		about.intro,
		'',
		'## Currently',
		'',
		about.currently,
		'',
		'## Exploring',
		'',
		about.exploring,
		...(links ? ['', '## Elsewhere', '', links] : []),
		''
	].join('\n');
}

/** vCard text: backslashes, commas, semicolons and line breaks escaped (RFC 6350 3.4). */
const vtext = (value: string) => value.replace(/\\/g, '\\\\').replace(/,/g, '\\,').replace(/;/g, '\\;').replace(/\r?\n/g, '\\n');

/** Lines longer than 75 octets folded onto continuation lines, as vCard asks. */
function fold(line: string): string {
	const bytes = new TextEncoder();
	const parts: string[] = [];
	let current = '';
	for (const character of line) {
		if (bytes.encode(current + character).length > (parts.length ? 74 : 75)) {
			parts.push(current);
			current = '';
		}
		current += character;
	}
	parts.push(current);
	return parts.join('\r\n ');
}

/** Names the network a profile link is on, by its address, for vCard's SOCIALPROFILE. */
function service(href: string): string | undefined {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return undefined;
	}
	const host = url.hostname.replace(/^www\./, '');
	if (host === 'bsky.app') return 'bluesky';
	if (host === 'github.com') return 'github';
	if (host === 'linkedin.com') return 'linkedin';
	if (/^\/@[\w.-]+\/?$/.test(url.pathname)) return 'mastodon';
	return undefined;
}

/**
 * The h-card as ContactSpec's contact.vcf (vCard 4.0): name, homepage, photo, bio, city, and each
 * profile link, social networks as SOCIALPROFILE (RFC 9554) and the rest as URL.
 */
export function contactVcard(identity: SiteIdentity, about?: Pick<HomeAbout, 'bio' | 'links'>): string {
	const [given, ...rest] = identity.name.split(' ');
	const family = rest.join(' ');
	const bio = about?.bio ?? identity.note;
	const links = about?.links ?? identity.profiles;
	const lines = [
		'BEGIN:VCARD',
		'VERSION:4.0',
		'KIND:individual',
		`FN:${vtext(identity.name)}`,
		`N:${vtext(family)};${vtext(given)};;;`,
		`URL;PREF=1:${identity.url}`,
		`PHOTO:${identity.photo}`,
		`NOTE:${vtext(bio)}`,
		`ADR;TYPE=home:;;;${vtext(identity.locality)};;;`,
		...links.map((link) => {
			const network = service(link.href);
			return network ? `SOCIALPROFILE;SERVICE-TYPE=${network}:${link.href}` : `URL:${link.href}`;
		}),
		`SOURCE:${new URL(SOCIALSPEC_FILES.contact.path, identity.url).href}`,
		'END:VCARD'
	];
	return lines.map(fold).join('\r\n') + '\r\n';
}

/** The headers every SocialSpec file is served with. */
export const socialspecHeaders = (type: string): Record<string, string> => ({
	'Content-Type': type,
	'Access-Control-Allow-Origin': '*',
	'Cache-Control': 'public, max-age=300'
});
