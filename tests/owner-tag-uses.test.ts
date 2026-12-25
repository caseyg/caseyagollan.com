import { expect, test } from 'bun:test';
import { outlineDrafts } from '../src/lib/owner-tag-uses';
test('outline drafts sum nested rows', () => {
	const rows = [{ key: 'a', depth: 0 }, { key: 'b', depth: 1 }, { key: 'c', depth: 2 }, { key: 'd', depth: 0 }];
	expect(outlineDrafts(rows, { a: { posts: 0, drafts: 1 }, c: { posts: 0, drafts: 2 }, d: { posts: 1, drafts: 4 } })).toEqual([3, 2, 2, 4]);
});
