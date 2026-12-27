import { describe, expect, test } from 'bun:test';
import { entriesPath, stackRows, streamPlan } from '../src/lib/post-stream';
import { buildFeedIndex } from '../src/lib/server/posts-feed';
import type { Post } from '../src/lib/posts-types';

describe('a list of posts as rows', () => {
	const plan = streamPlan(['2026-12-26', '2026-12-26', '2026-12-01', '2025-03-04'], [['note'], ['photo'], ['like'], ['article']]);

	test('puts a date over each day and a divider between posts of a day', () => {
		expect(plan.rows).toEqual([{ day: '2026-12-26', post: 0 }, { post: 0 }, { post: 1, next: true }, { day: '2026-12-01', post: 2 }, { post: 2 }, { day: '2025-03-04', post: 3 }, { post: 3 }]);
		expect(plan.heads).toEqual([0, 0, 0, 3, 3, 5, 5]);
		expect(plan.at).toEqual([1, 2, 4, 6]);
		expect(plan.sizes).toHaveLength(plan.rows.length);
	});

	test('knows where each month begins', () => {
		expect(plan.months).toEqual([['2026-12', 0], ['2025-03', 5]]);
	});

	test('more posts leave the rows before them as they were', () => {
		const first = streamPlan(['2026-12-26', '2026-12-26'], [['note'], ['photo']]);
		expect(plan.rows.slice(0, first.rows.length)).toEqual(first.rows);
	});

	test('rows lie one under another', () => {
		expect([...stackRows([10, 20, 5])]).toEqual([0, 10, 30, 35]);
	});
});

test('the feed index has each entry’s day, and another version when the entries change', () => {
	const post = (slug: string, date: string) => ({ slug, date, type: 'note', content: '' }) as Post;
	const one = [post('a', '2026-12-26T10:00:00-05:00'), post('b', '2025-01-02T10:00:00-05:00')];
	const index = buildFeedIndex(one);
	expect(index.days).toEqual(['12-26', '01-02']);
	expect(buildFeedIndex([...one]).version).toBe(index.version);
	expect(buildFeedIndex(one.slice(1)).version).not.toBe(index.version);
	expect(entriesPath('v1', [3, 17])).toBe('/posts/feed-data/entries.json?v=v1&at=3,17');
});
