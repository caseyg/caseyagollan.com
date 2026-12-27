import { describe, expect, test } from 'bun:test';
import { agoLabel, bucketTip, countWords, plainExcerpt, postStats, withoutPeople, type StatEntry } from '../src/lib/post-stats';
import { statsData } from '../src/lib/server/post-stats';
import type { Post } from '../src/lib/posts-types';

const NOW = new Date(2026, 11, 5);
const entry = (d: string, t: string, more: Partial<StatEntry> = {}): StatEntry => ({ d, t, w: 0, ...more });
const post = (more: Partial<Post>): Post => ({ slug: 's', type: 'note', date: '2026-12-01T10:00:00-05:00', content: '', filePath: 'content/notes/s.md', ...more });

describe('words', () => {
	test('counts what a reader reads, not markup or addresses', () => {
		expect(countWords('Hello **world**, it’s [a link](https://example.com/some/long/path) https://example.com')).toBe(5);
		expect(countWords('<p>One <a href="https://example.com">two</a></p>\n![alt](a.jpg)\n```\ncode here\n```')).toBe(2);
		expect(countWords('')).toBe(0);
	});

	test('names an untitled post by its first words', () => {
		expect(plainExcerpt('# A *short* one')).toBe('A short one');
		const long = plainExcerpt('word '.repeat(40));
		expect(long.endsWith('…')).toBe(true);
		expect(long.length).toBeLessThanOrEqual(61);
	});
});

test('ago is said in the largest unit that fits', () => {
	expect([0, 3, 21, 120, 800].map(agoLabel)).toEqual(['today', '3d', '3w', '4mo', '2y']);
});

describe('postStats', () => {
	const data = {
		tagNames: { indieweb: 'IndieWeb' },
		people: { '@ada@example.social': 'https://example.social/@ada' },
		entries: [
			entry('2026-12-04', 'note', { w: 40, n: ['mastodon', 'bluesky'], g: ['indieweb'], h: '/2026/12/04/a/', l: 'A' }),
			entry('2026-12-04', 'like', { s: 1, n: ['mastodon'], a: '@ada@example.social' }),
			entry('2026-06-01', 'photo', { w: 10, p: 1, h: '/2026/06/01/b/', l: 'B' }),
			entry('2024-01-15', 'article', { w: 900, h: '/2024/01/15/c/', l: 'C' }),
			entry('2024-01-20', 'repost', { s: 1, n: ['bluesky'], a: '@ada@example.social' }),
			entry('2024-01-21', 'note', { w: 6, q: 1, h: '/2024/01/21/d/', l: 'D' })
		] satisfies StatEntry[]
	};
	const stats = postStats(data, NOW);
	const row = (label: string) => stats.rows.find((r) => r.label === label)?.values;

	test('figures for 30 days, a year and all time', () => {
		expect(stats.columns).toEqual(['30 days', '1 year', 'All time']);
		// Casey's own posts only; a quote is one of them.
		expect(row('Posts')).toEqual(['1', '2', '4']);
		expect(row('Days with a post')).toEqual(['1', '2', '4']);
		expect(row('Words')).toEqual(['40', '50', '956']);
		expect(row('Words per post')).toEqual(['40', '25', '239']);
		expect(row('With pictures ÷ posts')).toEqual(['0%', '50%', '25%']);
		expect(row('On Mastodon ÷ posts')).toEqual(['100%', '50%', '25%']);
		// Other people's posts are counted apart.
		expect(row('Likes')).toEqual(['1', '1', '1']);
		expect(row('Reposts')).toEqual(['0', '0', '1']);
	});

	test('a month per bucket from the first post to this month', () => {
		expect(stats.months).toHaveLength(36);
		// One series per kind, own kinds first in a fixed order, then other people's posts set aside.
		expect(stats.series).toEqual([{ name: 'Photos' }, { name: 'Notes' }, { name: 'Quotes' }, { name: 'Articles' }, { name: 'Likes', aside: true }, { name: 'Reposts', aside: true }]);
		expect(stats.months[0]).toMatchObject({ label: 'January 2024', tick: '2024', values: [0, 0, 1, 1, 0, 1] });
		expect(stats.months.at(-1)).toMatchObject({ label: 'December 2026', values: [0, 1, 0, 0, 1, 0] });
		expect(stats.months.at(-1)!.tick).toBeUndefined();
		expect(stats.months.filter((m) => m.tick).map((m) => m.tick)).toEqual(['2024', '2025', '2026']);
		expect(stats.wordSeries).toEqual([{ name: 'Photos' }, { name: 'Notes' }, { name: 'Quotes' }, { name: 'Articles' }]);
		expect(stats.wordMonths[0].values).toEqual([0, 0, 6, 900]);
	});

	test('a bar names its posts, newest first, and opens its month in the archive', () => {
		// The repost has no words of its own to show here, so it is counted, not named.
		const none = { items: [], more: 0 };
		expect(stats.months[0]).toMatchObject({ href: '/2024/01/', tips: [none, none, { items: [{ icon: '❝', text: 'D' }], more: 0 }, { items: [{ icon: '📄', text: 'C' }], more: 0 }, none, { items: [], more: 1 }] });
		expect(stats.wordMonths[0].tips).toEqual([none, none, { items: [{ icon: '❝', text: 'D' }], more: 0 }, { items: [{ icon: '📄', text: 'C' }], more: 0 }]);
		// A month with no posts has nothing to open.
		expect(stats.months[1]).toEqual({ label: 'February 2024', values: [0, 0, 0, 0, 0, 0] });
	});

	test('kinds past the named ones share a series, or keep their name when alone', () => {
		const one = postStats({ ...data, entries: [...data.entries, entry('2026-12-01', 'video', { w: 3 })] }, NOW);
		expect(one.series.map(({ name }) => name)).toEqual(['Photos', 'Notes', 'Quotes', 'Articles', 'Videos', 'Likes', 'Reposts']);
		const two = postStats({ ...data, entries: [...data.entries, entry('2026-12-01', 'video'), entry('2026-12-02', 'checkin')] }, NOW);
		expect(two.series.map(({ name }) => name)).toContain('Other');
		expect(two.months.at(-1)!.values[4]).toBe(2);
		// Kinds with no words stay out of the words chart.
		expect(two.wordSeries.map(({ name }) => name)).not.toContain('Other');
	});

	test('a kind both Casey’s and other people’s gets two series with two names', () => {
		const both = postStats({ ...data, entries: [...data.entries, entry('2026-12-01', 'bookmark', { w: 3 }), entry('2026-12-02', 'bookmark', { s: 1 })] }, NOW);
		const names = both.series.map(({ name }) => name);
		expect(names).toContain('Bookmarks');
		expect(names).toContain('Others’ bookmarks');
		expect(new Set(names).size).toBe(names.length);
	});

	test('a row’s strip has a mark for each month with posts', () => {
		const notes = stats.types.find((t) => t.label === 'Notes')!;
		expect(notes.marks!.filter(Boolean)).toEqual([{ label: 'December 2026', href: '/2026/12/', tip: { items: [{ icon: '📝', text: 'A' }], more: 0 } }]);
		expect(notes.marks).toHaveLength(notes.months.length);
		expect(stats.saved[0].marks!.at(-1)).toMatchObject({ href: '/2026/12/', tip: { items: [], more: 1 } });
	});

	test('a tooltip names five posts and counts the rest', () => {
		const tip = bucketTip(Array.from({ length: 8 }, (_, i) => entry(`2026-12-0${i + 1}`, 'note', { l: `N${i + 1}` })));
		expect(tip.items.map((item) => item.text)).toEqual(['N8', 'N7', 'N6', 'N5', 'N4']);
		expect(tip.more).toBe(3);
	});

	test('how a liked post begins stays out of the page everyone gets', () => {
		const bare = withoutPeople({ tagNames: {}, people: { '@ada@example.social': 'https://example.social/@ada' }, entries: [entry('2026-12-04', 'like', { s: 1, a: '@ada@example.social', l: 'Theirs' }), entry('2026-12-04', 'note', { l: 'Mine', h: '/2026/12/04/a/' })] });
		expect(bare.entries).toEqual([entry('2026-12-04', 'like', { s: 1 }), entry('2026-12-04', 'note', { l: 'Mine', h: '/2026/12/04/a/' })]);
	});

	test('types, tags and people with their last day and months', () => {
		expect(stats.types.map((t) => t.label)).toEqual(['Notes', 'Photos', 'Quotes', 'Articles']);
		expect(stats.types[0]).toMatchObject({ href: '/type/notes/', count: 1, ago: 1 });
		expect(stats.types[2].href).toBeUndefined();
		expect(stats.saved.map((t) => [t.label, t.count])).toEqual([['Likes', 1], ['Reposts', 1]]);
		expect(stats.tags).toMatchObject([{ label: '#IndieWeb', href: '/tags/indieweb/', count: 1 }]);
		expect(stats.people).toMatchObject([{ label: '@ada@example.social', href: 'https://example.social/@ada', count: 2, ago: 1 }]);
		expect(stats.people[0].months[0]).toBe(1);
	});

	test('writing, latest first and longest first', () => {
		expect(stats.recent.map((r) => r.label)).toEqual(['A', 'B', 'D', 'C']);
		expect(stats.longest.map((r) => r.words)).toEqual([900, 40, 10, 6]);
	});

	test('no posts, no rows', () => {
		expect(postStats({ entries: [], tagNames: {}, people: {} }, NOW)).toMatchObject({ rows: [], months: [], types: [] });
	});
});

describe('statsData', () => {
	const snapshot = { version: 1 as const, url: 'https://example.social/@ada/1', platform: 'mastodon' as const, author: { name: 'Ada', handle: '@ada@example.social', url: 'https://example.social/@ada' }, published: '', fetchedAt: '', html: '<p>Their words are not counted</p>', images: [] };

	test('a written post keeps its words, copies, tags and address', () => {
		const { entries, tagNames } = statsData([post({ content: 'Four words right here', category: ['IndieWeb'], syndication: ['https://social.coop/@caseyg/123', 'https://bsky.app/profile/x/post/y'], photo: [{ url: 'a.jpg' }] })]);
		expect(entries[0]).toEqual({ d: '2026-12-01', t: 'note', w: 4, p: 1, u: 600, i: 1, n: ['bluesky', 'mastodon'], g: ['indieweb'], h: '/2026/12/01/s/', l: 'Four words right here' });
		expect(tagNames).toEqual({ indieweb: 'IndieWeb' });
	});

	test('a like counts no words and names whose post it was', () => {
		const { entries, people } = statsData([post({ type: 'like', content: 'ignored', socialSnapshots: [snapshot] })]);
		expect(entries[0]).toEqual({ d: '2026-12-01', t: 'like', w: 0, s: 1, n: ['mastodon'], a: '@ada@example.social', l: 'Their words are not counted' });
		expect(people).toEqual({ '@ada@example.social': 'https://example.social/@ada' });
	});

	test('a repost with nothing added is someone else’s; with words, or a note that quotes, it is a quote of Casey’s own', () => {
		const { entries } = statsData([
			post({ type: 'repost', socialSnapshots: [snapshot] }),
			post({ type: 'repost', content: 'Three words added', socialSnapshots: [snapshot] }),
			post({ content: 'Quoting this', properties: { 'quotation-of': ['https://example.social/@ada/1'] } })
		]);
		expect(entries.map(({ s, q, w }) => [s, q, w])).toEqual([[1, undefined, 0], [undefined, 1, 3], [undefined, 1, 2]]);
	});

	test('nothing of a post’s text beyond a short name leaves the server', () => {
		const { entries } = statsData([post({ content: 'word '.repeat(200) })]);
		expect(entries[0].l!.length).toBeLessThanOrEqual(61);
	});
});

test('an excerpt says entities as the characters they stand for', async () => {
	const { plainExcerpt } = await import('../src/lib/post-stats');
	expect(plainExcerpt('<p>read the intro &amp; pre-order, it&#39;s &quot;out&quot;</p>')).toBe('read the intro & pre-order, it\'s "out"');
});
