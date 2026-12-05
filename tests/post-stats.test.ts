import { describe, expect, test } from 'bun:test';
import { agoLabel, countWords, plainExcerpt, postStats, type StatEntry } from '../src/lib/post-stats';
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
			entry('2026-12-04', 'like', { n: ['mastodon'], a: '@ada@example.social' }),
			entry('2026-06-01', 'photo', { w: 10, p: 1, h: '/2026/06/01/b/', l: 'B' }),
			entry('2024-01-15', 'article', { w: 900, h: '/2024/01/15/c/', l: 'C' }),
			entry('2024-01-20', 'repost', { n: ['bluesky'], a: '@ada@example.social' })
		] satisfies StatEntry[]
	};
	const stats = postStats(data, NOW);
	const row = (label: string) => stats.rows.find((r) => r.label === label)?.values;

	test('figures for 30 days, a year and all time', () => {
		expect(stats.columns).toEqual(['30 days', '1 year', 'All time']);
		expect(row('Posts')).toEqual(['2', '3', '5']);
		expect(row('Written')).toEqual(['1', '2', '3']);
		expect(row('Likes and reposts')).toEqual(['1', '1', '2']);
		expect(row('Days with a post')).toEqual(['1', '2', '4']);
		expect(row('Words')).toEqual(['40', '50', '950']);
		expect(row('Words per post')).toEqual(['40', '25', '317']);
		expect(row('With pictures ÷ written')).toEqual(['0%', '50%', '33%']);
		expect(row('On Mastodon ÷ all')).toEqual(['100%', '67%', '40%']);
	});

	test('a month per bucket from the first post to this month', () => {
		expect(stats.months).toHaveLength(36);
		expect(stats.months[0]).toEqual({ label: 'January 2024', tick: '2024', values: [1, 1] });
		expect(stats.months.at(-1)).toEqual({ label: 'December 2026', values: [1, 1] });
		expect(stats.months.filter((m) => m.tick).map((m) => m.tick)).toEqual(['2024', '2025', '2026']);
		expect(stats.wordMonths[0].values).toEqual([900]);
	});

	test('types, tags and people with their last day and months', () => {
		expect(stats.types.map((t) => t.label)).toEqual(['Likes', 'Notes', 'Photos', 'Reposts', 'Articles']);
		expect(stats.types[0]).toMatchObject({ href: '/type/likes/', count: 1, ago: 1 });
		expect(stats.tags).toMatchObject([{ label: '#IndieWeb', href: '/tags/indieweb/', count: 1 }]);
		expect(stats.people).toMatchObject([{ label: '@ada@example.social', href: 'https://example.social/@ada', count: 2, ago: 1 }]);
		expect(stats.people[0].months[0]).toBe(1);
	});

	test('writing, latest first and longest first', () => {
		expect(stats.recent.map((r) => r.label)).toEqual(['A', 'B', 'C']);
		expect(stats.longest.map((r) => r.words)).toEqual([900, 40, 10]);
	});

	test('no posts, no rows', () => {
		expect(postStats({ entries: [], tagNames: {}, people: {} }, NOW)).toMatchObject({ rows: [], months: [], types: [] });
	});
});

describe('statsData', () => {
	const snapshot = { version: 1 as const, url: 'https://example.social/@ada/1', platform: 'mastodon' as const, author: { name: 'Ada', handle: '@ada@example.social', url: 'https://example.social/@ada' }, published: '', fetchedAt: '', html: '<p>Their words are not counted</p>', images: [] };

	test('a written post keeps its words, copies, tags and address', () => {
		const { entries, tagNames } = statsData([post({ content: 'Four words right here', category: ['IndieWeb'], syndication: ['https://social.coop/@caseyg/123', 'https://bsky.app/profile/x/post/y'], photo: [{ url: 'a.jpg' }] })]);
		expect(entries[0]).toEqual({ d: '2026-12-01', t: 'note', w: 4, p: 1, n: ['bluesky', 'mastodon'], g: ['indieweb'], h: '/2026/12/01/s/', l: 'Four words right here' });
		expect(tagNames).toEqual({ indieweb: 'IndieWeb' });
	});

	test('a like counts no words and names whose post it was', () => {
		const { entries, people } = statsData([post({ type: 'like', content: 'ignored', socialSnapshots: [snapshot] })]);
		expect(entries[0]).toEqual({ d: '2026-12-01', t: 'like', w: 0, n: ['mastodon'], a: '@ada@example.social' });
		expect(people).toEqual({ '@ada@example.social': 'https://example.social/@ada' });
	});

	test('nothing of a post’s text beyond a short name leaves the server', () => {
		const { entries } = statsData([post({ content: 'word '.repeat(200) })]);
		expect(entries[0].l!.length).toBeLessThanOrEqual(61);
	});
});
