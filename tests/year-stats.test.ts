import { describe, expect, test } from 'bun:test';
import { withoutPeople, type StatEntry, type StatsData } from '../src/lib/post-stats';
import { statsData } from '../src/lib/server/post-stats';
import { yearWords } from '../src/lib/server/year-words';
import { spanInAddress, spanStats, statYears, wordsOfYears, yearAddress, yearInAddress, yearOutline, yearsOverview, yearStats } from '../src/lib/year-stats';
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
		const stats = yearStats(data([entry('2026-12-06', 'note', { u: 23 * 60 + 5 }), entry('2026-11-29', 'note', { u: 23 * 60 + 50 }), entry('2026-11-30', 'note', { u: 9 * 60 })]), 2026, new Date(2026, 11, 27));
		expect(stats.hours.rows[6].cells[23]).toMatchObject({ value: 2, ringed: true });
		expect(stats.hours.rows[0].cells[9]?.value).toBe(1);
		expect(stats.hours.figures[0]).toEqual({ label: 'Busiest hour', values: ['Sun 11 PM'] });
	});

	test('the most posts in one sitting: each within half an hour of the one before', () => {
		const stats = yearStats(
			data([entry('2026-03-01', 'note', { u: 600 }), entry('2026-03-01', 'note', { u: 620 }), entry('2026-03-01', 'note', { u: 649 }), entry('2026-03-01', 'note', { u: 700 }), entry('2026-03-02', 'note', { u: 5 })]),
			2026,
			NOW
		);
		const at = stats.hours.figures.findIndex((row) => row.label === 'Most in one sitting');
		expect(stats.hours.figures[at].values).toEqual(['3 posts']);
		expect(stats.hours.figures[at + 1].label).toBe('Mar 1, from 10:00 AM');
	});

	test('where the posts were first posted, and whose words they are', () => {
		const stats = yearStats(data([entry('2026-01-01', 'note', { w: 60 }), entry('2026-01-02', 'note', { w: 20, f: 'b' }), entry('2026-01-03', 'article', { w: 120, r: 50 }), entry('2026-01-04', 'like', { s: 1, f: 'm' })]), 2026, NOW);
		expect(stats.first).toEqual([{ label: 'This site', value: 2 }, { label: 'Bluesky', value: 1, tag: 'bluesky', href: '/tags/bluesky/' }]);
		expect(stats.whose?.slice(0, 2)).toEqual([{ label: 'Casey', values: ['150', '75%'] }, { label: 'AI', values: ['50', '25%'] }]);
		expect(yearStats(data([entry('2026-01-01', 'note', { w: 60 })]), 2026, NOW).whose).toBeUndefined();
	});

	test('every year at once, a square per week, with the longest quiet', () => {
		const { rows, figures } = yearsOverview(data([entry('2023-01-03', 'note'), entry('2023-01-05', 'note'), entry('2025-06-01', 'note'), entry('2026-12-01', 'note'), entry('2024-02-02', 'like', { s: 1 })]), NOW);
		expect(rows.map((row) => row.year)).toEqual([2023, 2024, 2025, 2026]);
		expect(rows[0].cells[0]).toMatchObject({ value: 2, label: 'Week of Jan 1, 2023' });
		// A year with nothing of Casey's own is still a row.
		expect(rows[1].cells.every((cell) => !cell?.value)).toBe(true);
		// Weeks after today are still to come.
		expect(rows[3].cells[50]?.hollow).toBe(true);
		const at = figures.findIndex((row) => row.label === 'Longest quiet');
		expect(figures[at].values).toEqual(['878 days']);
		expect(figures[at + 1].label).toBe('Jan 5, 2023 – Jun 1, 2025');
	});

	test('a year picked is named in the address, the newest too', () => {
		expect(yearInAddress('https://x.test/posts/data/?year=2018', [2026, 2018])).toBe(2018);
		expect(yearInAddress('https://x.test/posts/data/?year=2019', [2026, 2018])).toBeUndefined();
		expect(yearInAddress('https://x.test/posts/data/?year=soon', [2026, 2018])).toBeUndefined();
		expect(yearInAddress('https://x.test/posts/data/', [2026, 2018])).toBeUndefined();
		expect(yearAddress('https://x.test/posts/data/?owner=demo', 2018)).toBe('https://x.test/posts/data/?owner=demo&year=2018');
		expect(yearAddress('https://x.test/posts/data/?year=2018', 2026)).toBe('https://x.test/posts/data/?year=2026');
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
		expect(stats.compare?.then).toBe('2025');
		expect(stats.compare?.through).toBe('Dec 5');
		const row = (label: string) => stats.compare?.rows.find((one) => one.label === label);
		// December 20 of last year is past the stretch this year has had.
		expect(row('Posts')).toEqual({ label: 'Posts', now: 2, then: 1 });
		expect(row('Words')).toEqual({ label: 'Words', now: 20, then: 5 });
		expect(row('Likes')).toEqual({ label: 'Likes', types: ['like'], now: 0, then: 1 });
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

describe('year outline', () => {
	test('a row for every section, each with its headline figure', () => {
		const stats = yearStats(data([entry('2026-01-01', 'note'), entry('2026-01-02', 'note'), entry('2026-01-03', 'note'), entry('2025-01-02', 'note')]), 2026, NOW);
		expect(stats.posts).toBe(3);
		const rows = yearOutline(stats);
		expect(rows.map((row) => row.id)).toEqual(['year-days', 'year-hours', 'year-words', 'year-voice', 'year-questions', 'year-whose', 'year-from', 'year-lengths', 'year-compare', 'year-pictures', 'year-biggest']);
		const figure = (id: string) => rows.find((row) => row.id === id)?.figure;
		expect(figure('year-days')).toBe('3 days');
		expect(rows.find((row) => row.id === 'year-compare')).toMatchObject({ title: 'Against 2025', figure: '3× the posts' });
		// A section with nothing in it keeps its row, without a figure.
		expect(figure('year-pictures')).toBeUndefined();
		expect(yearOutline(stats, true).at(-1)).toMatchObject({ id: 'year-sites', title: 'Sites linked' });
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

	test('only Casey’s own words: nothing an AI wrote, nothing quoted', () => {
		const words = yearWords([
			post({ content: 'Lighthouse lighthouse. <ai by="Claude">Sprocket sprocket sprocket.</ai>\n\n> Marmalade marmalade, said someone else.' }),
			post({ content: 'Gasket gasket gasket.', properties: { 'ai-attribution': ['AIA EAI v1.0'] } })
		])['2026'];
		expect(words.top).toEqual([['lighthouse', 2]]);
	});

	test('the words that are this year’s, and the ones new to it', () => {
		const words = yearWords([
			post({ date: '2025-03-01T10:00:00-05:00', content: 'Website website website notes notes. Garden.' }),
			post({ date: '2026-03-01T10:00:00-05:00', content: 'Website website notes. Tablet tablet tablet tablet. Garden garden.' })
		]);
		// "website" is every year's; "tablet" is this one's alone.
		expect(words['2026'].top[0]).toEqual(['tablet', 4]);
		expect(words['2026'].top.map(([word]) => word)).not.toContain('website');
		expect(words['2026'].fresh).toEqual(['tablet']);
		expect(words['2025'].fresh).toEqual([]);
	});

	test('questions, with their posts, and the habits of the writing', () => {
		const words = yearWords([
			post({ date: '2026-03-01T10:00:00-05:00', content: 'It was soooo quiet (which I liked). Is anybody else keeping a paper calendar?? I LOVE it and love it. NASA agrees.' }),
			post({ date: '2026-04-01T10:00:00-05:00', content: 'What?? Really?' })
		])['2026'];
		expect(words.asked).toBe(1);
		expect(words.questions).toEqual([['Is anybody else keeping a paper calendar??', '/2026/03/01/s/']]);
		expect(words.asides).toBe(1);
		expect(words.doubled).toBe(2);
		expect(words.stretched).toEqual([1, ['soooo']]);
		// "LOVE" is also written small, so it is shouted; "NASA" never is, so it is a name.
		expect(words.shouted).toEqual([1, ['LOVE']]);
	});

	test('what the pictures show, from their descriptions', () => {
		const photo = (alt: string) => post({ type: 'photo', photo: [{ url: 'a.jpg', alt }] });
		const words = yearWords([photo('A window at night'), photo('A window and a table'), photo('Window showing a street')])['2026'];
		expect(words.seen).toEqual([['window', 3]]);
	});

	test('rides with the stats, the public page included, from Casey’s own posts only', () => {
		const full = statsData([post({ content: 'Sourdough sourdough' }), post({ type: 'like', content: 'Liked words liked words', properties: { 'like-of': ['https://example.com/x'] } })]);
		expect(full.words?.['2026'].top).toEqual([['sourdough', 2]]);
		expect(withoutPeople(full).words).toEqual(full.words);
	});

	test('notes the hour and the pictures described', () => {
		const [one] = statsData([post({ date: '2026-12-01T23:15:00-05:00', type: 'photo', photo: [{ url: 'a.jpg', alt: 'A dog' }, { url: 'b.jpg' }] })]).entries;
		expect(one).toMatchObject({ u: 23 * 60 + 15, i: 2, x: 1 });
	});

	test('a span of years reads as one: every March 3 on one square, set against the span before', () => {
		const stats = spanStats(
			data([entry('2012-03-03', 'note', { w: 10 }), entry('2013-03-03', 'note', { w: 30 }), entry('2014-02-29', 'note'), entry('2010-06-01', 'note'), entry('2011-06-01', 'note'), entry('2009-01-01', 'note'), entry('2015-01-01', 'note')]),
			2012,
			2014,
			NOW
		);
		expect(stats.label).toBe('2012–2014');
		expect(stats.from).toBe(2012);
		// March 3 of both years is one square, with no day's page to open.
		expect(stats.days.rows[2].cells[2]).toMatchObject({ value: 2, label: 'March 3, 2012–2014' });
		expect(stats.days.rows[2].cells[2]?.href).toBeUndefined();
		// The calendar is a leap year's.
		expect(stats.days.rows[1].cells.filter(Boolean)).toHaveLength(29);
		expect(stats.days.figures[0].values[0]).toBe('3 of 1,096');
		// Three years against the three before them.
		expect(stats.compare?.then).toBe('2009–2011');
		expect(stats.compare?.rows.find((row) => row.label === 'Posts')).toEqual({ label: 'Posts', now: 3, then: 3 });
	});

	test('one year as a span is the year', () => {
		const all = data([entry('2025-01-01', 'note'), entry('2026-01-02', 'note', { w: 3 })]);
		expect(spanStats(all, 2026, 2026, NOW)).toEqual(yearStats(all, 2026, NOW));
	});

	test('the words of several years add up, and say nothing they cannot', () => {
		const words = (more: object) => ({ top: [], fresh: [], months: ['a'], distinct: 9, once: 4, onceSome: ['x'], emoji: [], asked: 0, questions: [], asides: 0, doubled: 0, stretched: [0, []], shouted: [0, []], seen: [], ...more }) as never;
		const both = wordsOfYears([words({ top: [['paper', 3], ['ink', 1]], fresh: ['paper'], asked: 2, questions: [['Old?', '/a/']] }), words({ top: [['ink', 4]], fresh: ['ink', 'paper'], asked: 1, questions: [['New?', '/b/']] })])!;
		expect(both.top).toEqual([['ink', 5], ['paper', 3]]);
		expect(both.fresh).toEqual(['ink', 'paper']);
		expect(both.asked).toBe(3);
		expect(both.questions.map(([text]) => text)).toEqual(['New?', 'Old?']);
		expect([both.distinct, both.once, both.months]).toEqual([0, 0, []]);
	});

	test('an address names one year or a span of them', () => {
		expect(spanInAddress('https://x.test/posts/data/?year=2018', [2026, 2018, 2012])).toEqual([2018, 2018]);
		expect(spanInAddress('https://x.test/posts/data/?year=2012-2018', [2026, 2018, 2012])).toEqual([2012, 2018]);
		expect(spanInAddress('https://x.test/posts/data/?year=2018-2012', [2026, 2018, 2012])).toBeUndefined();
		expect(spanInAddress('https://x.test/posts/data/?year=2012-2019', [2026, 2018, 2012])).toBeUndefined();
		expect(yearAddress('https://x.test/posts/data/?year=2018', 2018, 2012)).toBe('https://x.test/posts/data/?year=2012-2018');
		expect(yearAddress('https://x.test/posts/data/?year=2012-2018', 2026, 2026)).toBe('https://x.test/posts/data/?year=2026');
	});
});
