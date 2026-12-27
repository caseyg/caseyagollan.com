import { describe, expect, test } from 'bun:test';
import { cleanNewTitles, withNewTitles } from '../src/lib/tag-outline';

describe('new titles from the series editor', () => {
	test('are made safe: one per post, none empty, none a tag’s or another site’s', () => {
		expect(cleanNewTitles([{ ref: '/2026/12/01/why/', title: ' Why \n I left ' }, { ref: '/2026/12/01/why', title: 'Later' }, { ref: 'draft:a', title: '  ' }, { ref: '/tags/ai/', title: '#ml' }, { ref: '//elsewhere', title: 'No' }, null])).toEqual([{ ref: '/2026/12/01/why', title: 'Later' }]);
		expect(cleanNewTitles('no')).toEqual([]);
	});
	test('go on every outline that holds them', () => {
		const outlines = [{ tag: 'a', entries: [{ ref: 'draft:x', title: 'Old', depth: 0 }] }, { tag: 'b', entries: [{ ref: 'draft:y', title: 'Y', depth: 0 }, { ref: 'draft:x', title: 'Older', depth: 1, related: true }] }];
		expect(withNewTitles(outlines, [{ ref: 'draft:x', title: 'New' }])).toEqual([{ tag: 'a', entries: [{ ref: 'draft:x', title: 'New', depth: 0 }] }, { tag: 'b', entries: [{ ref: 'draft:y', title: 'Y', depth: 0 }, { ref: 'draft:x', title: 'New', depth: 1, related: true }] }]);
	});
});
