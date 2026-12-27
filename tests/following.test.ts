import { describe, expect, test } from 'bun:test';
import { blueskyWebsites, followingEntries, mastodonWebsites, websiteAddress, wikiFollows, type Follow } from '../src/lib/following';
import { findFeed, pageFeeds, readSiteFeeds, syncFollowingFeeds } from '../src/lib/server/following-feeds';
import { parseFollowing } from '../src/lib/socialspec';

const follow = (label: string, name: string, ...websites: string[]): Follow => ({ id: label.toLowerCase(), label, name, count: 0, websites });
const NONE = { people: [] };

describe('websites of the accounts followed', () => {
	test('profiles, shared hosts and staff pages are not websites', () => {
		expect(websiteAddress('http://ada.example/blog?utm=1#x')).toBe('https://ada.example/blog');
		for (const address of ['https://github.com/ada', 'https://mastodon.example/@ada', 'https://bsky.app/profile/ada.example', 'https://news.example/people/ada', 'mailto:a@b.example']) expect(websiteAddress(address)).toBeUndefined();
	});

	test('a Bluesky handle counts when it is a domain of its own', () => {
		expect(blueskyWebsites('ada.example')).toEqual(['https://ada.example/']);
		expect(blueskyWebsites('ada.bsky.social')).toEqual([]);
	});

	test('a Mastodon profile gives its verified fields and those named as a website', () => {
		const link = (href: string) => `<a href="${href}">x</a>`;
		expect(mastodonWebsites([
			{ name: 'Blog', value: link('https://ada.example/') },
			{ name: 'Anything', value: link('https://verified.example/'), verified_at: '2026-01-01' },
			{ name: 'Employer', value: link('https://work.example/') },
			{ name: 'Website', value: 'ada dot example' }
		])).toEqual(['https://ada.example/', 'https://verified.example/']);
	});
});

test('a wiki page gives its linked blogs with their authors', () => {
	const found = wikiFollows('<p>Long live the blogroll, says <a href="https://no.example">someone</a></p><p><a href="http://a.example" class="external">Art &#x26; Co</a> (Ada One)</p><p>just a name</p><ul><li><a href="https://b.example/">B</a></li></ul>');
	expect(found.map(({ name, websites, names }) => [name, websites, names])).toEqual([
		['Art & Co (Ada One)', ['https://a.example/'], ['Art & Co', 'Ada One']],
		['B', ['https://b.example/'], ['B']]
	]);
});

describe('the list', () => {
	const sites = {
		'https://ada.example/': { at: 1, feed: 'https://ada.example/feed' },
		'https://ada-photos.example/': { at: 1, feed: 'https://ada-photos.example/rss' },
		'https://www.bo.example/': { at: 1, feed: 'https://www.bo.example/feed/' },
		'https://none.example/': { at: 1 }
	};

	test('one person followed twice is one entry under the name Casey gave', () => {
		const people = { people: [{ id: 'ada', name: 'Ada One', members: ['@ada.example', '@ada@m.example', 'secret.example', '@hidden.example'] }] };
		const entries = followingEntries([], [follow('@bo.example', 'Bo 🐝 :verified:', 'https://www.bo.example/'), follow('@ada@m.example', 'ada!!', 'https://ada-photos.example/', 'https://ada.example/'), follow('@ada.example', 'A.', 'https://ada.example/'), follow('@none.example', 'None', 'https://none.example/')], { ...sites, 'https://secret.example/': { at: 1, feed: 'https://secret.example/feed' } }, people);
		expect(entries.map(({ title, feeds }) => [title, feeds.map((feed) => [feed.text, feed.xmlUrl])])).toEqual([
			['Ada One', [['Ada One (ada-photos.example)', 'https://ada-photos.example/rss'], ['Ada One (ada.example)', 'https://ada.example/feed']]],
			['', [['Bo', 'https://www.bo.example/feed/']]]
		]);
		// What only the group knows stays private.
		expect(JSON.stringify(entries)).not.toMatch(/secret|hidden/);
	});

	test('a wiki blog joins the author already followed, and a shared feed is listed once', () => {
		const wiki = wikiFollows('<p><a href="https://ada-photos.example/">Photos</a> (Ada One)</p><p><a href="https://ada.example/">Ada’s blog</a></p>');
		const entries = followingEntries([], [follow('@ada.example', 'Ada One', 'https://ada.example/'), ...wiki], sites, NONE);
		expect(entries).toHaveLength(1);
		expect(entries[0].title).toBe('Ada One');
		expect(entries[0].feeds.map((feed) => feed.xmlUrl)).toEqual(['https://ada.example/feed', 'https://ada-photos.example/rss']);
	});

	test('what is written by hand wins, and what is hidden stays out', () => {
		const written = parseFollowing('- [Bo’s site](https://bo.example/) <https://bo.example/feed>\n\n## Hidden\n\n- https://ada.example/\n');
		const entries = followingEntries(written, [follow('@bo.example', 'Bo', 'https://www.bo.example/'), follow('@ada.example', 'Ada', 'https://ada.example/')], sites, NONE);
		expect(entries.flatMap((group) => group.feeds.map((feed) => feed.text))).toEqual(['Bo’s site']);
	});
});

describe('finding feeds', () => {
	const web = (pages: Record<string, string | number>) => async (url: string) => {
		const page = pages[url] ?? 404;
		const response = typeof page === 'number' ? new Response('', { status: page }) : new Response(page, { headers: { 'content-type': page.startsWith('<rss') ? 'application/rss+xml' : 'text/html' } });
		Object.defineProperty(response, 'url', { value: url });
		return response;
	};
	const link = (href: string, title = '') => `<link rel="alternate" type="application/rss+xml" title="${title}" href="${href}">`;

	test('reads the feeds a page names, comments and commented-out ones aside', () => {
		expect(pageFeeds(`<!-- ${link('/old.xml')} -->${link('/comments/feed')}${link('/a.xml?x=1&amp;y=2')}<link href='b.xml' type=application/atom+xml rel=alternate>`, 'https://a.example/blog/')).toEqual(['https://a.example/a.xml?x=1&y=2', 'https://a.example/blog/b.xml']);
	});

	test('takes a named feed only when it is there, then tries the usual addresses', async () => {
		expect(await findFeed('https://a.example/', web({ 'https://a.example/': link('/gone.xml') + link('/real.xml'), 'https://a.example/real.xml': '<rss>' }))).toBe('https://a.example/real.xml');
		expect(await findFeed('https://a.example/', web({ 'https://a.example/': link('/shy.xml'), 'https://a.example/shy.xml': 403 }))).toBe('https://a.example/shy.xml');
		expect(await findFeed('https://a.example/', web({ 'https://a.example/': 'hello', 'https://a.example/feed': 'hello', 'https://a.example/rss.xml': '<rss>' }))).toBe('https://a.example/rss.xml');
		expect(await findFeed('https://a.example/', web({ 'https://a.example/': 'hello' }))).toBeNull();
		expect(findFeed('https://a.example/', web({ 'https://a.example/': 500 }))).rejects.toThrow();
	});

	test('looks at a few websites a run, keeps a feed through an outage and drops who is no longer followed', async () => {
		const kept = new Map<string, string>();
		const PUBLISHING_STATE = { get: async (key: string) => (kept.has(key) ? { json: async () => JSON.parse(kept.get(key)!) } : null), put: async (key: string, value: string) => void kept.set(key, value) } as unknown as R2Bucket;
		const env = { PUBLISHING_STATE };
		const follows = (...bluesky: Follow[]) => kept.set('people/follows.json', JSON.stringify({ mastodon: [], bluesky }));
		follows(follow('@a.example', 'A', 'https://a.example/'), follow('@b.example', 'B', 'https://b.example/'));
		const up = web({ 'https://a.example/': link('/f.xml'), 'https://a.example/f.xml': '<rss>', 'https://b.example/': 'hello' });
		expect(await syncFollowingFeeds(env, { fetcher: up, now: 1, limit: 1 })).toEqual({ looked: 1, remaining: 1 });
		expect(await syncFollowingFeeds(env, { fetcher: up, now: 1, limit: 1 })).toEqual({ looked: 1, remaining: 0 });
		expect(await syncFollowingFeeds(env, { fetcher: up, now: 2 })).toEqual({ looked: 0, remaining: 0 });
		const month = 31 * 86_400_000;
		await syncFollowingFeeds(env, { fetcher: web({ 'https://a.example/': 500 }), now: month });
		expect((await readSiteFeeds(PUBLISHING_STATE))['https://a.example/']).toEqual({ at: month, failed: 1, feed: 'https://a.example/f.xml' });
		follows(follow('@b.example', 'B', 'https://b.example/'));
		await syncFollowingFeeds(env, { fetcher: up, now: 2 * month });
		expect(Object.keys(await readSiteFeeds(PUBLISHING_STATE))).toEqual(['https://b.example/']);
	});
});
