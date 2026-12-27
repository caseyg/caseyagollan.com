import { describe, expect, test } from 'bun:test';
import { byYear, editLinks, composerDraftItem, contentDraftItem, filterIndex, kindCounts, kindLabel, mergeDrafts, partings, sortIndex, isIndexOrder, type IndexItem } from '../src/lib/post-index';

const items: IndexItem[] = [
	{ key: 'a', href: '/a/', kind: 'note', title: 'Café hours on Sunday', date: '2026-12-06', tags: ['food'] },
	{ key: 'b', href: '/b/', kind: 'article', title: 'Changelog', date: '2026-11-01', tags: ['changelog', 'indieweb'] },
	{ key: 'c', href: '/c/', kind: 'like', title: 'Someone: a small web', date: '2025-01-02' }
];

describe('post index', () => {
	test('search matches every word in the title, ignoring case and accents, and #tags', () => {
		expect(filterIndex(items, 'cafe SUNDAY').map((item) => item.key)).toEqual(['a']);
		expect(filterIndex(items, '#indie').map((item) => item.key)).toEqual(['b']);
		expect(filterIndex(items, 'indieweb').map((item) => item.key)).toEqual(['b']);
		expect(filterIndex(items, '2025-01').map((item) => item.key)).toEqual(['c']);
		expect(filterIndex(items, '').length).toBe(3);
	});

	test('types narrow the list, none chosen keeps every type', () => {
		expect(filterIndex(items, '', ['note', 'like']).map((item) => item.key)).toEqual(['a', 'c']);
		expect(kindCounts(items)).toEqual([['article', 1], ['like', 1], ['note', 1]]);
		expect(kindLabel('reply')).toBe('Replies');
		expect(kindLabel('note', 1)).toBe('Note');
	});

	test('groups by year in the order given', () => {
		expect(byYear(items).map((group) => [group.year, group.items.length])).toEqual([['2026', 2], ['2025', 1]]);
	});

	test('drafts from both places become one list, last saved first, undated last', () => {
		const merged = mergeDrafts(
			[composerDraftItem({ id: 'x-1', kind: 'note', title: 'Saved', updated: '2026-12-06T18:25:00Z' }), composerDraftItem({ id: 'y-2', kind: 'article', title: 'From Otso', updated: '' })],
			[contentDraftItem({ path: '/2026/12/06/changelog/', folder: 'articles', title: 'Changelog', date: '2026-12-06T05:30:00Z', pull: { number: 25, title: 'Changelog' } })]
		);
		expect(merged.map((item) => item.title)).toEqual(['Saved', 'Changelog', 'From Otso']);
		expect(merged[1]).toMatchObject({ href: '/2026/12/06/changelog/edit/?pr=25', kind: 'article', note: 'Pull request #25' });
		expect(merged[0]).toMatchObject({ href: '/new/note/?draft=x-1', draftId: 'x-1' });
	});

	test('the owner’s lines lead to each post’s editor', () => {
		expect(editLinks([{ key: 'a', href: '/2026/12/06/slug/', kind: 'note', title: 'A', date: '2026-12-06' }, { key: 'b', href: '/2026/12/05/other', kind: 'note', title: 'B', date: '2026-12-05' }]).map((item) => item.href))
			.toEqual(['/2026/12/06/slug/edit/', '/2026/12/05/other/edit/']);
	});
});

describe('partings', () => {
	test('each day stands before the first line dated earlier, some at the same line, none past the last', () => {
		const line = (key: string, date: string) => ({ key, href: '#', kind: 'note', title: key, date });
		const found = partings([line('a', '2023-05-01'), line('undated', ''), line('b', '2022-11-29')], ['2023-03-14', '2022-11-30', '2022-08-22']);
		expect([...found]).toEqual([['b', ['2023-03-14', '2022-11-30']]]);
	});
});

describe('drafts list orders', () => {
	const items: IndexItem[] = [
		{ key: 'a', href: '#', kind: 'note', title: 'zebra', date: '2026-12-06T10:00:00Z' },
		{ key: 'b', href: '#', kind: 'article', title: 'Apple 10', date: '2026-12-04T10:00:00Z' },
		{ key: 'c', href: '#', kind: 'photo', title: 'apple 9', date: '' },
		{ key: 'd', href: '#', kind: 'article', title: 'Mango', date: '2026-12-05T10:00:00Z' }
	];
	test('last edited keeps the order given', () => expect(sortIndex(items, 'edited').map((item) => item.key)).toEqual(['a', 'b', 'c', 'd']));
	test('oldest edit first, undated last', () => expect(sortIndex(items, 'oldest').map((item) => item.key)).toEqual(['b', 'd', 'a', 'c']));
	test('title, ignoring case, numbers in order', () => expect(sortIndex(items, 'title').map((item) => item.key)).toEqual(['c', 'b', 'd', 'a']));
	test('type, then as given', () => expect(sortIndex(items, 'kind').map((item) => item.key)).toEqual(['b', 'd', 'a', 'c']));
	test('orders are recognised', () => { expect(isIndexOrder('title')).toBe(true); expect(isIndexOrder('random')).toBe(false); });
});
