import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { DEFAULT_HOME_ABOUT } from '../src/lib/home-about';
import { SITE_IDENTITY } from '../src/lib/identity';
import { aboutMarkdown, contactVcard, followingOpml, parseFollowing } from '../src/lib/socialspec';

describe('FollowSpec', () => {
	test('reads names, sites, feeds and headings from the Markdown list', () => {
		const groups = parseFollowing(`---\ntitle: Following\n---\n\n- [Anil Dash](https://www.anildash.com/) <https://www.anildash.com/feed.xml>\n- https://example.com/feed.xml\nA paragraph to pass over.\n\n## Podcasts\n\n- [Show](https://show.fm/) [feed](https://show.fm/rss)\n- [Bad](javascript:alert(1))\n`);
		expect(groups).toEqual([
			{ title: '', feeds: [{ text: 'Anil Dash', htmlUrl: 'https://www.anildash.com/', xmlUrl: 'https://www.anildash.com/feed.xml' }, { text: 'example.com', xmlUrl: 'https://example.com/feed.xml' }] },
			{ title: 'Podcasts', feeds: [{ text: 'Show', htmlUrl: 'https://show.fm/', xmlUrl: 'https://show.fm/rss' }] }
		]);
	});

	test('writes OPML 2.0 with escaped attributes and groups as outlines', () => {
		const opml = followingOpml([{ title: '', feeds: [{ text: 'A & "B"', xmlUrl: 'https://a.example/feed?x=1&y=2' }] }, { title: 'Pods', feeds: [{ text: 'P', xmlUrl: 'https://p.example/rss', htmlUrl: 'https://p.example/' }] }], SITE_IDENTITY);
		expect(opml).toStartWith('<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">');
		expect(opml).toContain('<title>Casey Gollan follows</title>');
		expect(opml).toContain('text="A &amp; &quot;B&quot;"');
		expect(opml).toContain('xmlUrl="https://a.example/feed?x=1&amp;y=2"');
		expect(opml).toMatch(/<outline text="Pods" title="Pods">\n\t\t\t<outline type="rss" text="P"[^>]*htmlUrl="https:\/\/p.example\/"\/>\n\t\t<\/outline>/);
	});

	test('the repository copy of the list has feeds and every one is a web address', () => {
		const feeds = parseFollowing(readFileSync('src/lib/data/following.md', 'utf8')).flatMap((group) => group.feeds);
		expect(feeds.length).toBeGreaterThan(50);
		for (const feed of feeds) expect(feed.xmlUrl).toMatch(/^https?:\/\//);
	});
});

describe('AboutSpec', () => {
	test('puts the bio in the summary and the homepage sections under headings', () => {
		const text = aboutMarkdown({ ...DEFAULT_HOME_ABOUT, bio: 'Says "hi": here' });
		expect(text).toStartWith('---\nsummary: "Says \\"hi\\": here"\n---\n\n## About Casey\n\n');
		expect(text).toContain(`## Currently\n\n${DEFAULT_HOME_ABOUT.currently}`);
		expect(text).toContain(`## Exploring\n\n${DEFAULT_HOME_ABOUT.exploring}`);
		for (const link of DEFAULT_HOME_ABOUT.links) expect(text).toContain(`(${link.href})`);
	});
});

describe('ContactSpec', () => {
	const card = contactVcard(SITE_IDENTITY, { bio: 'Artist; teacher, and more', links: [{ label: 'Mastodon', href: 'https://social.coop/@caseyg' }, { label: 'Bluesky', href: 'https://bsky.app/profile/caseyagollan.com' }, { label: 'Cal', href: 'https://cal.com/caseyg' }] });
	const lines = card.replace(/\r\n /g, '').split('\r\n');

	test('is a vCard 4.0 with CRLF lines', () => {
		expect(lines[0]).toBe('BEGIN:VCARD');
		expect(lines[1]).toBe('VERSION:4.0');
		expect(lines.at(-2)).toBe('END:VCARD');
		expect(card.endsWith('\r\n')).toBe(true);
		expect(card.replace(/\r\n/g, '')).not.toContain('\n');
	});

	test('names Casey, the homepage and the profiles', () => {
		expect(lines).toContain('FN:Casey Gollan');
		expect(lines).toContain('N:Gollan;Casey;;;');
		expect(lines).toContain('URL;PREF=1:https://caseyagollan.com/');
		expect(lines).toContain('NOTE:Artist\\; teacher\\, and more');
		expect(lines).toContain('SOCIALPROFILE;SERVICE-TYPE=mastodon:https://social.coop/@caseyg');
		expect(lines).toContain('SOCIALPROFILE;SERVICE-TYPE=bluesky:https://bsky.app/profile/caseyagollan.com');
		expect(lines).toContain('URL:https://cal.com/caseyg');
		expect(lines).toContain('SOURCE:https://caseyagollan.com/.well-known/contact.vcf');
	});

	test('folds lines longer than 75 octets', () => {
		const long = contactVcard(SITE_IDENTITY, { bio: 'é'.repeat(100), links: [] });
		for (const line of long.split('\r\n')) expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
		expect(long).toContain('\r\n é');
	});
});
