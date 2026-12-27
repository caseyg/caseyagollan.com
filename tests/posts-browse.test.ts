import { test, expect } from 'bun:test';
import { browseCounts, monthCounts, yearCounts } from '../src/lib/posts-browse';
import { authored } from '../src/lib/post-stats';

test('months end with the newest post and count back', () => {
	expect(monthCounts(['2026-12-03T10:00:00-05:00', '2026-12-01', '2026-10-09', '2025-01-01'], 3)).toEqual([1, 0, 2]);
	expect(monthCounts([], 2)).toEqual([0, 0]);
	// Across a new year.
	expect(monthCounts(['2026-01-05', '2025-12-31'], 2)).toEqual([1, 1]);
});

test('years run from the first to the last with the empty ones between', () => {
	expect(yearCounts(['2018-05-01', '2018-06-01', '2021-01-01'])).toEqual([{ year: '2018', count: 2 }, { year: '2019', count: 0 }, { year: '2020', count: 0 }, { year: '2021', count: 1 }]);
	expect(yearCounts([])).toEqual([]);
});

test('the tiles count photos, and only Casey\'s own posts over time', () => {
	const posts = [
		{ type: 'photo', date: '2026-12-01', content: '' },
		{ type: 'note', date: '2026-12-02', content: 'Hello' },
		{ type: 'like', date: '2026-12-03', content: '' },
		{ type: 'repost', date: '2026-12-03', content: '' },
		{ type: 'repost', date: '2026-11-03', content: 'A quote, with words.' }
	];
	const counts = browseCounts(posts, authored);
	expect(counts.photoCount).toBe(1);
	expect(counts.posts).toBe(3);
	expect(counts.months.slice(-2)).toEqual([1, 2]);
});
