import { describe, expect, test } from 'bun:test';
import { cleanOutline, hideDraft, seriesHillItems, seriesPlace, seriesProgress, outlineFor, outlineLines, outlineRef, outlinesHold, refFromHillKey, removeEntry, replaceRef, showDraft, withOutline, type TagOutline } from '../src/lib/tag-outline';
import { parseTagOutlinesFile, readTagOutlinesFile, tagOutlinesFile } from '../src/lib/tag-outline-file';

const series: TagOutline[] = [
	{
		tag: 'Making a website',
		entries: [
			{ ref: '/2026/12/01/why-i-left/', title: 'Why I left [Squarespace]', depth: 0 },
			{ ref: 'draft:2f6c1a9e-0000-4000-8000-000000000001', title: 'What I miss', depth: 1 },
			{ ref: '/tags/indieweb/', title: '#indieweb', depth: 0 }
		]
	}
];

describe('outline file', () => {
	test('writes each tag as a heading and its outline as a nested list of links', () => {
		expect(tagOutlinesFile(series)).toBe(
			'# Making a website\n\n- [Why I left \\[Squarespace\\]](/2026/12/01/why-i-left/)\n  - [What I miss](draft:2f6c1a9e-0000-4000-8000-000000000001)\n- [#indieweb](/tags/indieweb/)\n'
		);
	});

	test('reads back what it writes', () => {
		expect(parseTagOutlinesFile(tagOutlinesFile(series))).toEqual(series);
	});

	test('reads lists written by hand: tabs, other bullets, stray text', () => {
		const text = '# Essays\nSome words Casey left.\n* [One](/2026/01/01/one/)\n\t+ [Two](draft:abc)\n';
		expect(parseTagOutlinesFile(text)).toEqual([{ tag: 'Essays', entries: [{ ref: '/2026/01/01/one/', title: 'One', depth: 0 }, { ref: 'draft:abc', title: 'Two', depth: 1 }] }]);
	});

	test('an empty or broken file is no outlines', () => {
		expect(readTagOutlinesFile('')).toEqual([]);
		expect(readTagOutlinesFile('- [Orphan](/a/)')).toEqual([]);
	});
});

describe('outline rules', () => {
	test('refs stay on the site', () => {
		expect(outlineRef('/2026/12/01/a/')).toBe('/2026/12/01/a/');
		expect(outlineRef('draft:abc-1')).toBe('draft:abc-1');
		expect(outlineRef('https://example.com/')).toBe('');
		expect(outlineRef('//example.com/')).toBe('');
		expect(outlineRef('javascript:alert(1)')).toBe('');
		expect(outlineRef('draft:../x/y')).toBe('');
	});

	test('hill chart keys name outline refs', () => {
		expect(refFromHillKey('c:abc')).toBe('draft:abc');
		expect(refFromHillKey('p:/2026/12/01/a/')).toBe('/2026/12/01/a/');
		expect(refFromHillKey('x:abc')).toBe('');
	});

	test('cleaning keeps one line per page and depths that nest', () => {
		expect(cleanOutline([{ ref: '/a/', title: 'A', depth: 3 }, { ref: '/a', title: 'again', depth: 0 }, { ref: '/b/', title: 'B', depth: 4 }])).toEqual([
			{ ref: '/a/', title: 'A', depth: 0 },
			{ ref: '/b/', title: 'B', depth: 1 }
		]);
	});

	test('removing a line moves its children up a level', () => {
		const entries = [
			{ ref: '/a/', title: 'A', depth: 0 },
			{ ref: '/b/', title: 'B', depth: 1 },
			{ ref: '/c/', title: 'C', depth: 2 },
			{ ref: '/d/', title: 'D', depth: 0 }
		];
		expect(removeEntry(entries, 0).map((entry) => [entry.ref, entry.depth])).toEqual([['/b/', 0], ['/c/', 1], ['/d/', 0]]);
	});

	test('a draft shown goes at the end of each of its tags’ outlines, once', () => {
		let outlines = showDraft(series, 'draft:new', 'Part three', ['making a website', 'Essays']);
		outlines = showDraft(outlines, 'draft:new', 'Part 3', ['Making a website']);
		expect(outlineFor(outlines, 'Making a Website').at(-1)).toEqual({ ref: 'draft:new', title: 'Part 3', depth: 0 });
		expect(outlineFor(outlines, 'essays')).toEqual([{ ref: 'draft:new', title: 'Part three', depth: 0 }]);
		expect(outlinesHold(outlines, 'draft:new')).toBe(true);
	});

	test('a draft hidden leaves every outline, and an emptied outline goes', () => {
		const outlines = hideDraft(showDraft(series, 'draft:new', 'New', ['Essays', 'Making a website']), 'draft:new');
		expect(outlinesHold(outlines, 'draft:new')).toBe(false);
		expect(outlines.map((outline) => outline.tag)).toEqual(['Making a website']);
	});

	test('a draft published links to its post', () => {
		const outlines = replaceRef(series, 'draft:2f6c1a9e-0000-4000-8000-000000000001', '/2026/12/26/what-i-miss/', 'What I miss');
		expect(outlines[0].entries[1]).toEqual({ ref: '/2026/12/26/what-i-miss/', title: 'What I miss', depth: 1 });
	});

	test('setting a tag’s outline keeps its place and spelling', () => {
		const outlines = withOutline([...series, { tag: 'Essays', entries: [{ ref: '/e/', title: 'E', depth: 0 }] }], 'making a website', [{ ref: '/x/', title: 'X', depth: 0 }]);
		expect(outlines.map((outline) => outline.tag)).toEqual(['Making a website', 'Essays']);
		expect(withOutline(outlines, 'Essays', []).map((outline) => outline.tag)).toEqual(['Making a website']);
	});

	test('lines link published pages with their own titles; drafts show working titles; gone pages leave', () => {
		const pages = new Map([['/2026/12/01/why-i-left', { title: 'Why I left', href: '/2026/12/01/why-i-left/' }]]);
		const lines = outlineLines([...series[0].entries, { ref: '/gone/', title: '', depth: 0 }], (ref) => pages.get(ref.replace(/\/+$/, '')));
		expect(lines).toEqual([
			{ ref: '/2026/12/01/why-i-left/', title: 'Why I left', href: '/2026/12/01/why-i-left/', depth: 0 },
			{ ref: 'draft:2f6c1a9e-0000-4000-8000-000000000001', title: 'What I miss', depth: 1, draft: true },
			{ ref: '/tags/indieweb/', title: '#indieweb', depth: 0, draft: true }
		]);
	});
});

describe('series places', () => {
	const lines = [
		{ ref: '/a/', title: 'A', href: '/a/', depth: 0 },
		{ ref: 'draft:b', title: 'B', depth: 1, draft: true },
		{ ref: '/tags/x/', title: '#x', href: '/tags/x/', depth: 0 },
		{ ref: '/c/', title: 'C', href: '/c/', depth: 1 },
		{ ref: '/d/', title: 'D', href: '/d/', depth: 0 }
	];

	test('previous and next skip drafts and tag pages; the place counts drafts', () => {
		expect(seriesPlace('Essays', lines, '/c')).toEqual({ tag: 'Essays', href: '/tags/essays/', place: 3, count: 4, previous: { title: 'A', href: '/a/' }, next: { title: 'D', href: '/d/' }, lines });
		expect(seriesPlace('Essays', lines, '/a/')).toMatchObject({ place: 1, next: { href: '/c/' } });
		expect(seriesPlace('Essays', lines, '/a/')?.previous).toBeUndefined();
		expect(seriesPlace('Essays', lines, '/elsewhere/')).toBeUndefined();
	});
});

describe('a series hill', () => {
	test('keeps only the outline’s drafts, in its order, none hidden', () => {
		const items = [
			{ key: 'c:one', x: 10, title: 'One', hidden: true },
			{ key: 'c:other', x: 20, title: 'Other' },
			{ key: 'p:/2026/12/01/two/', x: 30, title: 'Two' }
		];
		const entries = [
			{ ref: '/2026/12/01/two', title: 'Two', depth: 0 },
			{ ref: 'draft:one', title: 'One', depth: 1 }
		];
		expect(seriesHillItems(items, entries).map((item) => [item.key, item.hidden])).toEqual([['p:/2026/12/01/two/', false], ['c:one', false]]);
	});
});

describe('seriesProgress', () => {
	test('counts published pieces of all, drafts counted and tag pages not', () => {
		const lines = [
			{ ref: '/2026/12/01/a/', title: 'A', href: '/2026/12/01/a/', depth: 0 },
			{ ref: '/tags/micropub/', title: '#Micropub', href: '/tags/micropub/', depth: 1 },
			{ ref: 'draft:b', title: 'B', depth: 1, draft: true },
			{ ref: '/2026/12/09/c/', title: 'C', depth: 0, draft: true }
		];
		expect(seriesProgress(lines)).toEqual({ published: 1, total: 3 });
	});
	test('an outline of tags alone is no series', () => {
		expect(seriesProgress([{ ref: '/tags/a/', title: '#a', href: '/tags/a/', depth: 0 }])).toBeUndefined();
		expect(seriesProgress([])).toBeUndefined();
	});
});
