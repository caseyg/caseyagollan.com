import { describe, expect, test } from 'bun:test';
import { combineInOutlines, placesTaken, cleanOutline, cleanWrittenOutline, inSeries, seriesHref, sharedRefs, hideDraft, seriesHillItems, showOutlinedDrafts, progressWords, seriesPlace, seriesProgress, outlineFor, outlineLines, outlineRef, outlinesHold, refFromHillKey, removeEntry, replaceRef, setOutline, showDraft, withOutline, writingSeries, type TagOutline } from '../src/lib/tag-outline';
import { parseTagOutlinesFile, readTagOutlinesFile, tagOutlinesFile } from '../src/lib/tag-outline-file';
import { seriesLineNote } from '../src/lib/series-hill';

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

	test('an outline being saved can hold words that aren’t a draft yet, each once', () => {
		const rows = [{ title: ' An  idea ', depth: 0 }, { ref: '', title: 'an idea', depth: 0 }, { ref: 'https://elsewhere.example/', title: 'Away', depth: 0 }, { ref: '/a/', title: 'An idea', depth: 3 }];
		expect(cleanWrittenOutline(rows)).toEqual([{ ref: '', title: 'An idea', depth: 0 }, { ref: '/a/', title: 'An idea', depth: 1 }]);
		expect(cleanOutline(rows)).toEqual([{ ref: '/a/', title: 'An idea', depth: 0 }]);
	});
	test('an outline set under a renamed tag takes the place of the one under its old name', () => {
		const entries = [{ ref: '/b/', title: 'B', depth: 0 }];
		expect(setOutline([{ tag: 'old', entries: [{ ref: '/a/', title: 'A', depth: 0 }] }], 'New', entries, (name) => (name.toLowerCase() === 'old' ? 'New' : name))).toEqual([{ tag: 'New', entries }]);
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

	test('two drafts made one share a line, in the place of the one gone where only that was there', () => {
		const outlines: TagOutline[] = [
			{ tag: 'Both', entries: [{ ref: 'draft:b', title: 'B', depth: 0 }, { ref: '/x/', title: 'X', depth: 1 }, { ref: 'draft:a', title: 'A', depth: 0, related: true }] },
			{ tag: 'One', entries: [{ ref: '/y/', title: 'Y', depth: 0 }, { ref: 'draft:b', title: 'B', depth: 1 }, { ref: '/z/', title: 'Z', depth: 2 }] }
		];
		const as = { ref: 'draft:a', title: 'A / B', depth: 0 };
		expect(placesTaken(outlines, 'draft:a', 'draft:b')).toEqual(['One']);
		expect(combineInOutlines(outlines, { from: 'draft:b', into: 'draft:a', as })).toEqual([
			{ tag: 'Both', entries: [{ ref: '/x/', title: 'X', depth: 0 }, { ref: 'draft:a', title: 'A / B', depth: 0, related: true }] },
			{ tag: 'One', entries: [{ ref: '/y/', title: 'Y', depth: 0 }, { ref: 'draft:a', title: 'A / B', depth: 1 }, { ref: '/z/', title: 'Z', depth: 2 }] }
		]);
		// One that couldn't be deleted keeps its line.
		expect(combineInOutlines(outlines, { into: 'draft:a', as })[1]).toEqual(outlines[1]);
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
		{ ref: '/a/', title: 'A', href: '/a/', depth: 0, shared: true },
		{ ref: 'draft:b', title: 'B', depth: 1, draft: true },
		{ ref: '/tags/x/', title: '#x', href: '/tags/x/', depth: 0 },
		{ ref: '/c/', title: 'C', href: '/c/', depth: 1 },
		{ ref: '/d/', title: 'D', href: '/d/', depth: 0 }
	];

	test('previous and next skip drafts and tag pages; the place counts drafts', () => {
		expect(seriesPlace('Essays', lines, '/c')).toEqual({ tag: 'Essays', href: '/tags/essays/', place: 3, count: 4, previous: { title: 'A', href: '/a/in/essays/' }, next: { title: 'D', href: '/d/' }, here: '/c/', lines });
		expect(seriesPlace('Essays', lines, '/a/')).toMatchObject({ place: 1, here: '/a/in/essays/', next: { href: '/c/' } });
		expect(seriesPlace('Essays', lines, '/a/')?.previous).toBeUndefined();
		expect(seriesPlace('Essays', lines, '/elsewhere/')).toBeUndefined();
	});
});

describe('addresses inside a series', () => {
	test('a post keeps its own address with the series after it', () => {
		expect(inSeries('/2026/12/26/slug/', 'E-ink')).toBe('/2026/12/26/slug/in/e-ink/');
		expect(inSeries('/2026/12/26/slug', 'comm technology')).toBe('/2026/12/26/slug/in/comm%20technology/');
	});
	test('only published posts in more than one series are read inside one', () => {
		const post = { ref: '/a/', title: 'A', href: '/a/', depth: 0, shared: true };
		expect(seriesHref({ ...post, shared: undefined }, 'Essays')).toBe('/a/');
		expect(seriesHref(post, 'Essays')).toBe('/a/in/essays/');
		expect(seriesHref(post)).toBe('/a/');
		expect(seriesHref({ ...post, related: true }, 'Essays')).toBe('/a/');
		expect(seriesHref({ ref: '/tags/x/', title: '#x', href: '/tags/x/', depth: 0 }, 'Essays')).toBe('/tags/x/');
		expect(seriesHref({ ref: 'draft:b', title: 'B', depth: 0, draft: true }, 'Essays')).toBeUndefined();
	});
});

describe('posts in more than one series', () => {
	const entry = (ref: string, related?: boolean) => ({ ref, title: ref, depth: 0, ...(related ? { related } : {}) });
	test('are those on two tags’ outlines, however they are spelled; related lines don’t count', () => {
		const outlines = [
			{ tag: 'E-ink', entries: [entry('/a/'), entry('/b/'), entry('/c/')] },
			{ tag: 'Technology', entries: [entry('/a'), entry('/b/', true)] },
			{ tag: 'eink', entries: [entry('/c/')] }
		];
		expect([...sharedRefs(outlines, (name) => (name === 'eink' ? 'E-ink' : name))]).toEqual(['/a']);
	});
	test('are marked on the lines drawn', () => {
		expect(outlineLines([entry('/a/')], () => ({ title: 'A', href: '/a/', shared: true }))[0].shared).toBe(true);
	});
});

describe('a series hill', () => {
	test('keeps only the outline’s drafts, in its order, each shown or hidden as on the main hill', () => {
		const items = [
			{ key: 'c:one', x: 10, title: 'One', hidden: true },
			{ key: 'c:other', x: 20, title: 'Other', hidden: false },
			{ key: 'p:/2026/12/01/two/', x: 30, title: 'Two', hidden: false }
		];
		const entries = [
			{ ref: '/2026/12/01/two', title: 'Two', depth: 0 },
			{ ref: 'draft:one', title: 'One', depth: 1 }
		];
		expect(seriesHillItems(items, entries).map((item) => [item.key, item.hidden])).toEqual([['p:/2026/12/01/two/', false], ['c:one', true]]);
		expect(showOutlinedDrafts(items, [{ tag: 'T', entries }]).find((item) => item.key === 'c:one')?.hidden).toBe(false);
	});
});

describe('related lines', () => {
	const outline: TagOutline[] = [
		{
			tag: 'Essays',
			entries: [
				{ ref: '/a/', title: 'A', depth: 0 },
				{ ref: '/r/', title: 'Elsewhere', depth: 0, related: true },
				{ ref: 'draft:x', title: 'X', depth: 0, related: true },
				{ ref: '/b/', title: 'B', depth: 0 }
			]
		}
	];

	test('are written with a "related" link title and read back', () => {
		const file = tagOutlinesFile(outline);
		expect(file).toContain('- [Elsewhere](/r/ "related")');
		expect(parseTagOutlinesFile(file)).toEqual(outline);
	});

	test('stay out of the count, previous and next, and the series hill', () => {
		const lines = outlineLines(outline[0].entries, (ref) => (ref === 'draft:x' ? undefined : { title: ref.slice(1, 2).toUpperCase(), href: ref }));
		expect(lines[1].related).toBe(true);
		const place = seriesPlace('Essays', lines, '/b/')!;
		expect([place.place, place.count, place.previous?.href]).toEqual([2, 2, '/a/']);
		expect(seriesPlace('Essays', lines, '/r/')).toBeUndefined();
		expect(seriesHillItems([{ key: 'c:x' }], outline[0].entries)).toEqual([]);
		expect(outlinesHold(outline, 'draft:x')).toBe(false);
	});
});

describe('seriesProgress', () => {
	test('counts published pieces of all, drafts counted and tag pages not', () => {
		const lines = [
			{ ref: '/2026/12/01/a/', title: 'A', href: '/2026/12/01/a/', depth: 0 },
			{ ref: '/tags/micropub/', title: '#Micropub', href: '/tags/micropub/', depth: 1 },
			{ ref: 'draft:b', title: 'B', depth: 1, draft: true },
			{ ref: '/2026/12/09/c/', title: 'C', depth: 0, draft: true },
			{ ref: '/elsewhere/', title: 'Related', href: '/elsewhere/', depth: 0, related: true }
		];
		expect(seriesProgress(lines)).toEqual({ published: 1, total: 3 });
	});
	test('an outline of tags alone is no series', () => {
		expect(seriesProgress([{ ref: '/tags/a/', title: '#a', href: '/tags/a/', depth: 0 }])).toBeUndefined();
		expect(seriesProgress([])).toBeUndefined();
	});
});

describe('series notes', () => {
	test('progress in words', () => {
		expect(progressWords({ published: 3, total: 5 })).toBe('3 published / 2 drafts');
		expect(progressWords({ published: 0, total: 1 })).toBe('1 draft');
		expect(progressWords({ published: 2, total: 2 })).toBe('2 published');
	});
	test('a draft is WIP, with its hill place when shown; a post has its date', () => {
		const places = new Map([['draft:one', 46]]);
		expect(seriesLineNote({ ref: 'draft:one', title: 'One', depth: 0, draft: true }, places, undefined)).toBe('WIP 46%');
		expect(seriesLineNote({ ref: 'draft:two', title: 'Two', depth: 0, draft: true }, places, undefined)).toBe('WIP');
		expect(seriesLineNote({ ref: '/2026/12/01/a/', title: 'A', depth: 0, href: '/2026/12/01/a/', published: '2026-12-01T00:00:00Z' }, places, new Date('2026-12-04T00:00:00Z'))).toBe('3 days ago');
	});
});

describe('series beside a post being written', () => {
	const lines = [
		{ ref: '/2026/12/01/one/', title: 'One', href: '/2026/12/01/one/', depth: 0 },
		{ ref: 'draft:x', title: 'X', depth: 1, draft: true },
		{ ref: '/tags/other/', title: '#other', href: '/tags/other/', depth: 0 },
		{ ref: 'draft:r', title: 'R', depth: 0, draft: true, related: true }
	];
	const all = [{ tag: 'E-ink', lines: lines.slice(0, 1) }, { tag: 'Making', lines }];

	test('places a draft on an outline, then the series whose tag it only carries', () => {
		expect(writingSeries(all, 'draft:x', ['e-ink', 'loose']).map(({ tag, place, count }) => [tag, place, count])).toEqual([['Making', 2, 2], ['E-ink', undefined, 1]]);
	});
	test('a new post has only its tags, and a related line is not a place', () => {
		expect(writingSeries(all, undefined, [])).toEqual([]);
		expect(writingSeries(all, undefined, ['making'])[0].place).toBeUndefined();
		expect(writingSeries(all, 'draft:r', [])).toEqual([]);
	});
});
