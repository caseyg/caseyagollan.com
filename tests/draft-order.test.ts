import { describe, expect, test } from 'bun:test';
import { moving, sortedPlaces } from '../src/lib/draft-order';
import { changedDraft } from '../src/lib/drafts-events';
import { activeTags, combineInSeries, filterIndex, groupBySeries, indexPlaces, sortIndex, tagCounts, type IndexItem } from '../src/lib/post-index';

const places = [{ id: 'a', position: 3000 }, { id: 'b', position: 2000 }, { id: 'c', position: 1000 }];

describe('Casey’s own order of drafts, as the Otso apps keep it', () => {
	test('highest first, ties by id whatever the case', () => {
		expect(sortedPlaces([{ id: 'b', position: 1 }, { id: 'A', position: 1 }, { id: 'c', position: 2 }]).map(place => place.id)).toEqual(['c', 'A', 'b']);
	});

	test('a move writes one position between the new neighbours', () => {
		expect(moving('c', 'a', 'b', places)).toEqual({ c: 2500 });
		expect(moving('a', 'c', undefined, places)).toEqual({ a: 0 });
		expect(moving('c', undefined, 'a', places, 100)).toEqual({ c: 3001 });
		expect(moving('c', undefined, 'a', places, 9999)).toEqual({ c: 9999 });
	});

	test('neighbours that leave no room spread out the drafts around', () => {
		const close = [{ id: 'a', position: 2 }, { id: 'b', position: 2.001 }, { id: 'c', position: 1 }];
		const changes = moving('c', 'b', 'a', close);
		const after = sortedPlaces(close.map(place => ({ ...place, position: changes[place.id] ?? place.position })));
		expect(after.map(place => place.id)).toEqual(['b', 'c', 'a']);
	});

	test('a neighbour the list doesn’t know moves nothing', () => {
		expect(moving('a', 'zzz', undefined, places)).toEqual({});
	});
});

const item = (key: string, extra: Partial<IndexItem> = {}): IndexItem => ({ key, href: '#', kind: 'note', title: key, date: '', draftId: key, ...extra });

describe('the drafts list in the own order, and by tags', () => {
	test('hub drafts by position, others where they were last saved', () => {
		const items = [item('x', { position: 10 }), item('y', { position: Date.parse('2026-01-02') }), { ...item('pr'), draftId: undefined, date: '2026-01-01' }];
		expect(sortIndex(items, 'own').map(one => one.key)).toEqual(['y', 'pr', 'x']);
		expect(indexPlaces(items).find(place => place.id === 'pr')?.position).toBe(Date.parse('2026-01-01'));
	});

	test('tags are counted once each, most used first, and every picked one must match', () => {
		const items = [item('one', { tags: ['Otso', 'apps'] }), item('two', { tags: ['otso'] }), item('three', { tags: ['ai', 'https://example.com/person'] })];
		expect(tagCounts(items)).toEqual([['Otso', 2], ['ai', 1], ['apps', 1]]);
		expect(filterIndex(items, '', [], ['OTSO']).map(one => one.key)).toEqual(['one', 'two']);
		expect(filterIndex(items, '', [], ['otso', 'apps']).map(one => one.key)).toEqual(['one']);
		expect(activeTags(['gone', 'ai'], items)).toEqual(['ai']);
	});

	test('the hub’s change notices name the draft', () => {
		expect(changedDraft(JSON.stringify({ type: 'changed', draft: { id: 'abc' } }))).toBe('ABC');
		expect(changedDraft('pong')).toBeUndefined();
	});
});

test('the own order puts drafts under their series, in the outline’s order, the rest after', () => {
	const item = (id: string): IndexItem => ({ key: `composer:${id}`, href: '#', kind: 'note', title: id, date: '', draftId: id });
	const content: IndexItem = { key: 'content:/2026/12/01/changelog/', href: '#', kind: 'article', title: 'Changelog', date: '' };
	const { groups, rest } = groupBySeries([item('A'), item('B'), content, item('C'), item('D')], [
		{ key: 'ai', name: 'AI', refs: ['/2026/01/01/published/', 'draft:C', 'draft:a'] },
		{ key: 'meta', name: 'meta', refs: ['/2026/12/01/changelog', 'draft:C'] },
		{ key: 'done', name: 'done', refs: ['/2026/01/01/published/'] }
	]);
	expect(groups.map((group) => [group.name, group.lines.map((line) => line.item.title)])).toEqual([['AI', ['C', 'A']], ['meta', ['Changelog', 'C']]]);
	expect(rest.map((line) => line.item.title)).toEqual(['B', 'D']);
	const keys = [...groups.flatMap((group) => group.lines), ...rest].map((line) => line.key);
	expect(new Set(keys).size).toBe(keys.length);
});

test('a draft added to another leaves one line for both in each series', () => {
	const item = (id: string): IndexItem => ({ key: `composer:${id}`, href: '#', kind: 'note', title: id, date: '', draftId: id });
	const series = [
		{ key: 'both', name: 'both', refs: ['draft:A', 'draft:C', 'draft:B'] },
		{ key: 'from', name: 'from', refs: ['draft:C', 'draft:B'] },
		{ key: 'into', name: 'into', refs: ['draft:A'] }
	];
	const change = { into: item('A'), from: item('B'), as: item('N') };
	expect(combineInSeries(series, change).map((one) => one.refs)).toEqual([['draft:N', 'draft:C'], ['draft:C', 'draft:N'], ['draft:N']]);
	expect(combineInSeries(series, { ...change, kept: true }).map((one) => one.refs)).toEqual([['draft:N', 'draft:C', 'draft:B'], ['draft:C', 'draft:B'], ['draft:N']]);
});
