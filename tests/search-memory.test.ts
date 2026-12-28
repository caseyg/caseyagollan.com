import { expect, test } from 'bun:test';
import { lastSearch, rememberSearch } from '../src/lib/search-memory';

function storage(start?: string) {
	const kept = new Map<string, string>(start === undefined ? [] : [['search:last', start]]);
	return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
}
const search = { query: 'fonts', filters: { Year: ['2026'], Tag: [] }, index: 12, offset: -40, unfolded: ['/a/'] };

test('a search comes back with its filters, place and unfolded results', () => {
	const tab = storage();
	rememberSearch(search, tab);
	expect(lastSearch(tab)).toEqual({ ...search, filters: { Year: ['2026'] } });
	rememberSearch({ ...search, query: '' }, tab);
	expect(lastSearch(tab)?.filters).toEqual({ Year: ['2026'] });
});

test('an emptied search is forgotten', () => {
	const tab = storage();
	rememberSearch(search, tab);
	rememberSearch({ ...search, query: ' ', filters: { Year: [] } }, tab);
	expect(lastSearch(tab)).toBeUndefined();
});

test('nothing usable in storage, or no storage, is no search', () => {
	expect(lastSearch(storage())).toBeUndefined();
	expect(lastSearch(storage('{oops'))).toBeUndefined();
	expect(lastSearch(storage('{"index":3}'))).toBeUndefined();
	expect(lastSearch(storage('{"query":"a","index":"x","filters":7}'))).toEqual({ query: 'a', filters: {}, index: 0, offset: 0, unfolded: [] });
	const off = () => { throw new Error('off'); };
	expect(lastSearch({ getItem: off })).toBeUndefined();
	expect(() => rememberSearch(search, { setItem: off, removeItem: off })).not.toThrow();
});
