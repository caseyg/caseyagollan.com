import { describe, expect, test } from 'bun:test';
import { withoutPeople, type StatEntry, type StatsData } from '../src/lib/post-stats';
import { statsData } from '../src/lib/server/post-stats';
import { yearWords } from '../src/lib/server/year-words';
import { statYears, yearStats } from '../src/lib/year-stats';
import type { Post } from '../src/lib/posts-types';

const NOW = new Date(2026, 11, 5);
const entry = (d: string, t: string, more: Partial<StatEntry> = {}): StatEntry => ({ d, t, w: 0, ...more });
const data = (entries: StatEntry[], more: Partial<StatsData> = {}): StatsData => ({ entries, tagNames: {}, people: {}, ...more });
const post = (more: Partial<Post>): Post => ({ slug: 's', type: 'note', date: '2026-12-01T10:00:00-05:00', content: '', filePath: 'content/notes/s.md', ...more });

describe('year stats', () => {
	test('lists the years with posts of Casey’s own, newest first', () => {
		expect(statYears(data([entry('2024-03-01', 'note'), entry('2026-01-02', 'note'), entry('2025-05-05', 'like', { s: 1 })]))).toEqual([2026, 2024]);
	});

	test('the days: a square per day, the longest run and the longest break, to today', () => {
		const stats = yearStats(data([entry('2026-01-01', 'note'), entry('2026-01-02', 'note'), entry('2026-01-03', 'note'), entry('2026-03-01', 'note'), entry('2026-01-02', 'like', { s: 1 })]), 2026, NOW);
		expect(stats.partial).toBe(true);
		expect(stats.days.rows).toHaveLength(12);
		expect(stats.days.rows[1].cells.filter(Boolean)).toHaveLength(28);
		expect(stats.days.rows[0].cells[1]).toMatchObject({ value: 1, href: '/2026/01/02/' });
		// After today, the days are still to come.
		expect(stats.days.rows[11].cells[10]?.hollow).toBe(true);
		const figure = (label: string) => stats.days.figures.find((row) => row.label === label)?.values[0];
		expect(figure('Days with a post')).toBe('4 of 339');
		expect(figure('Longest run')).toBe('3 days');
		// The longest stretch without a post runs from March 2 to today.
		expect(figure('Longest break')).toBe('279 days');
	});

	test('the hours of the week, by the clock where each post was made', () => {
		// December 6, 2026 is a Sunday.
		const stats = yearStats(data([entry('2026-12-06', 'note', { u: 23 }), entry('2026-11-29', 'note', { u: 23 }), entry('2026-11-30', 'note', { u: 9 })]), 2026, new Date(2026, 11, 27));
		expect(stats.hours.rows[6].cells[23]).toMatchObject({ value: 2, ringed: true });
		expect(stats.hours.rows[0].cells[9]?.value).toBe(1);
		expect(stats.hours.figures[0]).toEqual({ label: 'Busiest hour', values: ['Sun 11 PM'] });
	});

	test('lengths sort posts by words, with the middle post’s', () => {
		const stats = yearStats(data([entry('2026-01-01', 'photo'), entry('2026-01-02', 'note', { w: 30 }), entry('2026-01-03', 'article', { w: 1200 })]), 2026, NOW);
		expect(stats.lengths.buckets.map((bucket) => bucket.values[0])).toEqual([1, 0, 0, 1, 0, 0, 0, 0, 1]);
		expect(stats.lengths.figures[0]).toEqual({ label: 'Words in the middle post', values: ['30'] });
	});

	test('against the year before, over the same stretch of it', () => {
		const stats = yearStats(
			data([entry('2026-02-01', 'note', { w: 10 }), entry('2026-02-02', 'note', { w: 10 }), entry('2025-02-01', 'note', { w: 5 }), entry('2025-12-20', 'note'), entry('2025-03-01', 'like', { s: 1 })]),
			2026,
			NOW
		);
		expect(stats.compare?.then).toBe(2025);
		expect(stats.compare?.through).toBe('Dec 5');
		const row = (label: string) => stats.compare?.rows.find((one) => one.label === label);
		// December 20 of last year is past the stretch this year has had.
		expect(row('Posts')).toEqual({ label: 'Posts', now: 2, then: 1 });
		expect(row('Words')).toEqual({ label: 'Words', now: 20, then: 5 });
		expect(row('Likes')).toEqual({ label: 'Likes', now: 0, then: 1 });
		expect(yearStats(data([entry('2026-02-01', 'note')]), 2026, NOW).compare).toBeUndefined();
	});

	test('the busiest day, pictures described and, with the owner’s data, sites linked', () => {
		const list = [
			entry('2026-04-01', 'note', { h: '/a/', l: 'A', w: 5, k: ['example.org'] }),
			entry('2026-04-01', 'photo', { h: '/b/', l: 'B', i: 2, x: 1, k: ['example.org', 'other.net'] }),
			entry('2026-05-01', 'note', { h: '/c/', l: 'C' })
		];
		const stats = yearStats(data(list), 2026, NOW);
		expect(stats.biggest).toMatchObject({ label: 'Wednesday, April 1', href: '/2026/04/01/' });
		expect(stats.biggest?.rows.map((row) => row.label)).toEqual(['A', 'B']);
		expect(stats.pictures?.rows[0].cells.filter(Boolean).map((cell) => cell?.hollow ?? false)).toEqual([false, true]);
		expect(stats.pictures?.figures[1].values[0]).toBe('1 (50%)');
		expect(stats.sites).toEqual([
			{ label: 'example.org', href: 'https://example.org', value: 2 },
			{ label: 'other.net', href: 'https://other.net', value: 1 }
		]);
		expect(yearStats(withoutPeople(data(list)), 2026, NOW).sites).toEqual([]);
	});
});

describe('year words', () => {
	test('counts Casey’s words by year, leaving out common words, addresses, mentions and file names', () => {
		const words = yearWords([
			post({ date: '2026-03-01T10:00:00-05:00', content: 'The garden is growing. Garden notes 🫶 https://example.com/garden @friend@example.social IMG_2580' }),
			post({ date: '2026-03-04T10:00:00-05:00', content: 'More garden work, and a zine 🫶' }),
			post({ date: '2026-06-01T10:00:00-05:00', content: 'A zine about a protocol. Protocol talk, protocol again.' })
		])['2026'];
		expect(words.top[0]).toEqual(['garden', 3]);
		expect(words.top.map(([word]) => word)).not.toContain('the');
		expect(words.top.map(([word]) => word)).not.toContain('img_2580');
		expect(words.months[2]).toBe('garden');
		expect(words.months[5]).toBe('protocol');
		expect(words.months[0]).toBeNull();
		expect(words.emoji).toEqual([['🫶', 2]]);
		expect(words.onceSome).toContain('growing');
	});

	test('rides with the stats, the public page included, from Casey’s own posts only', () => {
		const full = statsData([post({ content: 'Sourdough sourdough' }), post({ type: 'like', content: 'Liked words liked words', properties: { 'like-of': ['https://example.com/x'] } })]);
		expect(full.words?.['2026'].top).toEqual([['sourdough', 2]]);
		expect(withoutPeople(full).words).toEqual(full.words);
	});

	test('notes the hour and the pictures described', () => {
		const [one] = statsData([post({ date: '2026-12-01T23:15:00-05:00', type: 'photo', photo: [{ url: 'a.jpg', alt: 'A dog' }, { url: 'b.jpg' }] })]).entries;
		expect(one).toMatchObject({ u: 23, i: 2, x: 1 });
	});
});
