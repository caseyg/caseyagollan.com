import { describe, expect, test } from 'bun:test';
import { tagSpeller } from '../src/lib/tag-tree';
import { parseTagOutlinesFile, tagOutlinesFile } from '../src/lib/tag-outline-file';
import { cleanNewTitles, withNewTitles, withRenamedTags } from '../src/lib/tag-outline';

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

describe('tags renamed in the series editor', () => {
	test('keep their outlines, and lines that link them go to the new address, spaces and all', () => {
		const spell = tagSpeller({ tags: [{ name: 'Making sites', depth: 0, description: '' }], hidden: [], renamed: { web: 'Making sites' } });
		const outlines = withRenamedTags([{ tag: 'web', entries: [{ ref: 'draft:x', title: 'X', depth: 0 }] }, { tag: 'b', entries: [{ ref: '/tags/web/', title: '#web', depth: 0 }, { ref: '/tags/ai/', title: '#ai', depth: 0 }] }], spell);
		const saved = [{ tag: 'Making sites', entries: [{ ref: 'draft:x', title: 'X', depth: 0 }] }, { tag: 'b', entries: [{ ref: '/tags/making%20sites/', title: '#Making sites', depth: 0 }, { ref: '/tags/ai/', title: '#ai', depth: 0 }] }];
		expect(parseTagOutlinesFile(tagOutlinesFile(outlines))).toEqual(saved);
		expect(withRenamedTags(saved, tagSpeller({ tags: [], hidden: [], renamed: { 'making sites': 'web' } }))[1].entries[0]).toEqual({ ref: '/tags/web/', title: '#web', depth: 0 });
	});
});
