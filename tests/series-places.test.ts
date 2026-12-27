import { describe, expect, test } from 'bun:test';
import { arrangeSeries, cleanSeriesPlaces, placesInOrder, renameInPlaces, withPlaces } from '../src/lib/series-places';
import { commitTagTree } from '../src/lib/server/tag-tree';
import { cleanTagTree, renameTag, treeToSave } from '../src/lib/tag-tree';
import { parseTagTreeFile, tagTreeFile } from '../src/lib/tag-tree-file';

const places = { shown: ['c', 'a'], more: ['b'], hidden: ['d'] };
const keyed = (...keys: string[]) => keys.map((key) => ({ key }));

describe('series places', () => {
	test('come out in order, new series after the ones shown', () => {
		expect(arrangeSeries(keyed('a', 'b', 'c', 'd', 'new', 'newer'), places).map((one) => `${one.key} ${one.placing}`)).toEqual(['c shown', 'a shown', 'new shown', 'newer shown', 'b more', 'd hidden']);
		expect(arrangeSeries(keyed('a', 'b'), undefined).map((one) => one.key)).toEqual(['a', 'b']);
	});

	test('are made safe, each series once', () => {
		expect(cleanSeriesPlaces({ shown: ['#A', 'a', 3, null, ''], more: ['A', 'b'], hidden: 'x' })).toEqual({ shown: ['a', '3'], more: ['b'], hidden: [] });
		expect(cleanSeriesPlaces(undefined)).toBeUndefined();
		expect(cleanSeriesPlaces(['a'])).toBeUndefined();
	});

	test('keep series an edit did not show', () => {
		expect(withPlaces(places, { shown: ['b'], more: ['a'], hidden: [] })).toEqual({ shown: ['b', 'c'], more: ['a'], hidden: ['d'] });
	});

	test('in an order, each stays shown, folded or hidden as it was, and a new one is shown', () => {
		expect(placesInOrder(places, ['d', 'b', 'a', 'new', 'c'])).toEqual({ shown: ['a', 'new', 'c'], more: ['b'], hidden: ['d'] });
		expect(placesInOrder(undefined, ['b', 'a'])).toEqual({ shown: ['b', 'a'], more: [], hidden: [] });
	});
	test('follow a rename, and a merge takes the place of the one kept', () => {
		expect(renameInPlaces(places, 'a', 'z')).toEqual({ ...places, shown: ['c', 'z'] });
		expect(renameInPlaces(places, 'a', 'b')).toEqual({ ...places, shown: ['c'] });
		expect(renameTag(cleanTagTree({ tags: [{ name: 'a' }], series: places }), 'a', 'Z').series?.shown).toEqual(['c', 'z']);
	});

	test('are kept in the tag file and by a save', () => {
		const tree = cleanTagTree({ tags: [{ name: 'a' }], series: { ...places, hidden: [] } });
		expect(tagTreeFile(tree)).toContain('series:\n  shown:\n    - c\n    - a\n  more:\n    - b\n---');
		expect(parseTagTreeFile(tagTreeFile(tree))).toEqual(tree);
		expect(treeToSave(tree, {}, tree).series).toEqual(tree.series);
		expect(parseTagTreeFile(tagTreeFile(cleanTagTree({ tags: [{ name: 'a' }] }))).series).toBeUndefined();
	});

	test('stay when an editor that knows nothing of them saves', async () => {
		const before = tagTreeFile(cleanTagTree({ tags: [{ name: 'a' }], series: places }));
		let written = '';
		const fetcher = (async (_input: string | URL | Request, init?: RequestInit) => {
			if (init?.method === 'PUT') {
				written = Buffer.from(JSON.parse(String(init.body)).content, 'base64').toString();
				return Response.json({ content: { path: 'pages/tags/tags.md', sha: 't' }, commit: { sha: 'c1' } });
			}
			return Response.json({ type: 'file', path: 'pages/tags/tags.md', sha: 's', encoding: 'base64', content: Buffer.from(before).toString('base64') });
		}) as typeof fetch;
		await commitTagTree({ owner: 'o', repo: 'r', branch: 'main', token: 't' } as never, cleanTagTree({ tags: [{ name: 'a' }, { name: 'e' }] }), [], fetcher);
		expect(parseTagTreeFile(written).series).toEqual(places);
		expect(written).toContain('# e');
	});
});
