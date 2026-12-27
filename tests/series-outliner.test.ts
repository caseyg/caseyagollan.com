import { describe, expect, test } from 'bun:test';
import { $createRangeSelection, $getRoot, $getSelection, $isRangeSelection, $setSelection, type LexicalEditor } from 'lexical';
import { $bringIn, $choose, $cutLines, $enter, $erase, $indent, $linkMade, $makeHeading, $moveLines, $namedSeries, $newSeries, $paste, $step, $titled, combine, createOutliner, registerOutliner, readRows, writeRows } from '../src/lib/series-outliner/editor';
import { $lines, $linkOf, $settleLine, LineNode } from '../src/lib/series-outliner/nodes';
import { carried, combinedPool, combinedRows, editOver, find, fromNested, HEADING, headingAt, indented, nested, nestedRows, newNames, newTitles, plainNames, renamedTags, rowsFromText, rowsToText, savedLines, seriesChange, seriesParts, seriesRows, spotFor, stepSpot, titled, withDrafts, withNames } from '../src/lib/series-outliner/rows';
import type { OutlineCandidate, OutlineLine } from '../src/lib/tag-outline';
import { takeSteps } from '../src/lib/tag-tree';

const POOL: OutlineCandidate[] = [
	{ ref: 'draft:d1', title: 'Poem town', href: '/new/article/?draft=d1', draft: true, kind: 'draft' },
	{ ref: '/2026/12/01/why/', title: 'Why I left', href: '/2026/12/01/why/', kind: 'post' },
	{ ref: '/tags/e-ink/', title: '#e-ink', href: '/tags/e-ink/', kind: 'series' }
];
const words = (title: string, depth = 0): OutlineLine => ({ ref: '', title, depth });

function outliner(rows: OutlineLine[]): LexicalEditor {
	const editor = createOutliner();
	editor.registerNodeTransform(LineNode, $settleLine);
	writeRows(editor, rows);
	return editor;
}
const act = (editor: LexicalEditor, change: () => void) => editor.update(change, { discrete: true });
const shape = (editor: LexicalEditor) => editor.getEditorState().read(() => $lines().map((line) => `${line.getDepth()} ${line.getTextContent()}`));

describe('moving rows', () => {
	test('a row carries what is nested under it', () => {
		expect(carried([0, 1, 2, 1, 0], 1, 1)).toEqual({ from: 1, to: 3 });
		expect(carried([0, 1, 0], 0, 0)).toEqual({ from: 0, to: 2 });
	});
	test('Tab nests one step under the row above, and no deeper', () => {
		expect(indented([0, 0, 1], 1, 1, 1)).toEqual([0, 1, 2]);
		expect(indented([0, 1], 1, 1, 1)).toEqual([0, 1]);
		expect(indented([0, 0], 0, 0, 1)).toEqual([0, 0]);
		expect(indented([0, 1, 2], 1, 1, -1)).toEqual([0, 0, 1]);
		expect(indented([HEADING, 0, 0], 0, 0, 1)).toEqual([HEADING, 0, 0]);
	});
	test('depths always nest', () => expect(nested([2, 4, 0, HEADING, 3])).toEqual([0, 1, 0, HEADING, 0]));
	test('a drop is held to where the rows around it allow', () => {
		expect(spotFor([0, 1, 0], { from: 2, to: 3 }, 1, 0)).toEqual({ gap: 1, depth: 1 });
		expect(spotFor([0, 0, 0], { from: 2, to: 3 }, 1, 5)).toEqual({ gap: 1, depth: 1 });
		expect(spotFor([0, 0], { from: 1, to: 2 }, 1, 0)).toBeNull();
		expect(spotFor([0, 0], { from: 1, to: 2 }, 1, 1)).toEqual({ gap: 1, depth: 1 });
	});
	test('a series moves between series, and no line stands over the first', () => {
		expect(spotFor([-1, 0, -1, 0], { from: 2, to: 4 }, 1, 0)).toBeNull();
		expect(spotFor([-1, 0, -1, 0], { from: 2, to: 4 }, 0, 0)).toEqual({ gap: 0, depth: -1 });
		expect(spotFor([-1, 0, 0], { from: 2, to: 3 }, 0, 0)).toBeNull();
	});
	test('a step goes past a whole neighbour, and into the next series', () => {
		expect(stepSpot([0, 1, 0], { from: 2, to: 3 }, -1)).toEqual({ gap: 0, depth: 0 });
		expect(stepSpot([0, 0, 1], { from: 0, to: 1 }, 1)).toEqual({ gap: 3, depth: 0 });
		expect(stepSpot([-1, 0, -1, 0], { from: 1, to: 2 }, 1)).toEqual({ gap: 3, depth: 0 });
	});
});

describe('text and rows', () => {
	test('a copied outline pastes back as it was', () => {
		const rows: OutlineLine[] = [
			{ ref: '/2026/12/01/why/', title: 'Why I left', href: '/2026/12/01/why/', depth: 0 },
			{ ref: 'draft:d1', title: 'Poem town', href: '/new/article/?draft=d1', draft: true, depth: 1, related: true },
			words('Something new')
		];
		expect(rowsToText(rows)).toBe('- [Why I left](/2026/12/01/why/)\n  - [Poem town](draft:d1 "related")\n- Something new');
		expect(rowsFromText(rowsToText(rows), POOL)).toEqual(rows);
	});
	test('plain lists, names and addresses', () => {
		const text = 'One\n\t* [[poem town]]\n\t* #e-ink\n2. https://caseyagollan.com/2026/12/01/why/\n[Elsewhere](https://example.com/)';
		expect(rowsFromText(text, POOL).map((row) => [row.depth, row.ref, row.title])).toEqual([[0, '', 'One'], [1, 'draft:d1', 'Poem town'], [1, '/tags/e-ink/', '#e-ink'], [0, '/2026/12/01/why/', 'Why I left'], [0, '', 'Elsewhere']]);
	});
	test('headings are series only where the document holds them', () => {
		expect(rowsFromText('# e-ink\n- One\n# New one', POOL, 'flat').map((row) => [row.depth, row.title])).toEqual([[HEADING, '#e-ink'], [0, 'One'], [HEADING, 'New one']]);
		expect(rowsFromText('# e-ink', POOL).map((row) => [row.depth, row.title])).toEqual([[0, 'e-ink']]);
	});
	test('a document comes apart at its headings', () => {
		const { parts, loose } = seriesParts([words('stray'), words('#a', HEADING), words('1'), words('b', HEADING), words('A', HEADING), words('2')]);
		expect(loose.map((row) => row.title)).toEqual(['stray']);
		expect(parts.map((part) => [part.tag, part.lines.map((row) => row.title)])).toEqual([['a', ['1', '2']], ['b', []]]);
	});
	test('finding: every word, titles that start with them first', () => {
		const pool = ['A poem', 'Poem town', 'Town'].map((title) => ({ ref: title, title }));
		expect(find(pool, 'poem', 5).map((one) => one.title)).toEqual(['Poem town', 'A poem']);
		expect(find(pool, 'town poem', 5).map((one) => one.title)).toEqual(['Poem town']);
	});
	test('words become the drafts a save made of them', () => {
		expect(withDrafts([words('poem  TOWN', 1), words('Other')], POOL)).toEqual([{ ref: 'draft:d1', title: 'Poem town', href: '/new/article/?draft=d1', draft: true, depth: 1 }, words('Other')]);
	});
});

describe('saving every series at once', () => {
	test('what is linked twice is kept once, and what was under it still nests', () => {
		const link = (ref: string, depth: number): OutlineLine => ({ ref, title: ref, depth });
		expect(savedLines([link('draft:a', 0), link('draft:b', 0), link('draft:a', 1), link('draft:c', 2)])).toEqual([link('draft:a', 0), link('draft:b', 0), link('draft:c', 1)]);
	});
	const before = seriesRows([{ tag: 'One', lines: [words('a'), words('b', 1)] }, { tag: 'Two', lines: [words('c')] }]);
	const [one, a, b, two, c] = before;
	const entry = (title: string, depth = 0) => ({ ref: '', title, depth });

	test('nothing changed is nothing to save, nor is a name with nothing under it', () => {
		expect(seriesChange(before, before)).toBeNull();
		expect(seriesChange(before, [...before, words('Three', HEADING)])).toBeNull();
	});
	test('only the series that differ are sent, one taken out as empty', () => {
		expect(seriesChange(before, [one, a, two, c])).toEqual({ series: [{ tag: 'One', entries: [entry('a')] }] });
		expect(seriesChange(before, [one, a, b])).toEqual({ series: [{ tag: 'Two', entries: [] }] });
		expect(seriesChange(before, [one, a, b, c])).toEqual({ series: [{ tag: 'One', entries: [entry('a'), entry('b', 1), entry('c')] }, { tag: 'Two', entries: [] }] });
	});
	test('the order goes along when it differs', () => {
		expect(seriesChange(before, [two, c, one, a, b])).toEqual({ series: [], order: ['two', 'one'] });
		expect(seriesChange(before, [...before, words('Three', HEADING), words('d')])).toEqual({ series: [{ tag: 'Three', entries: [entry('d')] }], order: ['one', 'two', 'three'] });
	});
	test('an unsaved edit leaves what was saved elsewhere since', () => {
		const current = seriesRows([{ tag: 'One', lines: [words('a, elsewhere')] }, { tag: 'Two', lines: [words('c, elsewhere')] }, { tag: 'New', lines: [words('n')] }]);
		expect(seriesParts(editOver(current, before, [two, c, one, a])).parts.map(({ tag, lines }) => [tag, ...lines.map((line) => line.title)])).toEqual([['Two', 'c, elsewhere'], ['One', 'a'], ['New', 'n']]);
		expect(seriesParts(editOver(current, before, [one, a, b])).parts.map((part) => part.tag)).toEqual(['One', 'New']);
	});
});

describe('the editor', () => {
	test('lines a save made drafts of are linked where they stand', () => {
		const editor = outliner([words('An idea'), words('Another', 1)]);
		act(editor, () => { $lines()[1].selectEnd(); $linkMade([{ ref: 'draft:n', title: 'An idea', draft: true }]); });
		expect(readRows(editor)).toEqual([{ ref: 'draft:n', title: 'An idea', depth: 0, draft: true }, words('Another', 1)]);
	});
	test('Enter starts the next line, links an exact title, and steps an empty line out', () => {
		const editor = outliner([words('One'), words('poem town', 1)]);
		act(editor, () => { $lines()[1].selectEnd(); $enter(POOL); });
		expect(readRows(editor)[1].ref).toBe('draft:d1');
		expect(shape(editor)).toEqual(['0 One', '1 Poem town', '1 ']);
		act(editor, () => $enter(POOL));
		expect(shape(editor)).toEqual(['0 One', '1 Poem town', '0 ']);
	});
	test('Enter inside words splits them; above others opens the first under it', () => {
		const editor = outliner([words('One two'), words('Under', 1)]);
		act(editor, () => { ($lines()[0].getFirstChild() as never as { select(a: number, b: number): void }).select(3, 3); $enter(POOL); });
		expect(shape(editor)).toEqual(['0 One', '0 two', '1 Under']);
		act(editor, () => { $lines()[1].selectEnd(); $enter(POOL); });
		expect(shape(editor)).toEqual(['0 One', '0 two', '1 ', '1 Under']);
	});
	test('Tab takes what is nested along', () => {
		const editor = outliner([words('One'), words('Two'), words('Three', 1)]);
		act(editor, () => { $lines()[1].selectEnd(); $indent(1); });
		expect(shape(editor)).toEqual(['0 One', '1 Two', '2 Three']);
	});
	test('words typed beside a link get a line of their own', () => {
		const editor = outliner([{ ...POOL[1], depth: 0 }]);
		act(editor, () => { $lines()[0].selectEnd(); ($getSelection() as never as { insertText(text: string): void }).insertText('More'); });
		expect(shape(editor)).toEqual(['0 Why I left', '0 More']);
		expect(readRows(editor)[0].ref).toBe('/2026/12/01/why/');
	});
	test('choosing after [[ keeps the words before it', () => {
		const editor = outliner([words('Intro [[why')]);
		act(editor, () => { $lines()[0].selectEnd(); $choose(POOL[1]); });
		expect(shape(editor)).toEqual(['0 Intro', '0 Why I left']);
	});
	test('Backspace takes a link out whole, then steps the line out, then joins', () => {
		const editor = outliner([words('One'), { ...POOL[0], depth: 1 }]);
		act(editor, () => { $lines()[1].selectEnd(); expect($erase(true)).toBe(true); });
		expect(shape(editor)).toEqual(['0 One', '1 ']);
		act(editor, () => { $erase(true); $erase(true); });
		expect(shape(editor)).toEqual(['0 One']);
	});
	test('lines move with what is under them', () => {
		const editor = outliner([words('One'), words('Two'), words('Under two', 1)]);
		act(editor, () => { $lines()[1].selectEnd(); $step(-1); });
		expect(shape(editor)).toEqual(['0 Two', '1 Under two', '0 One']);
		act(editor, () => $moveLines({ from: 0, to: 2 }, { gap: 3, depth: 1 }));
		expect(shape(editor)).toEqual(['0 One', '1 Two', '2 Under two']);
	});
	test('a pasted list lands under the line, at its depth', () => {
		const editor = outliner([words('One'), words('Two', 1)]);
		act(editor, () => { $lines()[1].selectEnd(); $paste('- A\n  - #e-ink', POOL, false); });
		expect(shape(editor)).toEqual(['0 One', '1 Two', '1 A', '2 #e-ink']);
		expect(editor.getEditorState().read(() => !!$linkOf($lines()[3]))).toBe(true);
		expect(editor.getEditorState().read(() => $getRoot().getChildrenSize())).toBe(4);
	});
});

describe('series nested in one another', () => {
	const [A, B, C] = [0, 1, 2].map(headingAt);
	const TREE = {
		tags: [['technology', 0], ['web', 1], ['indieweb', 2], ['atmosphere', 2], ['css', 1], ['ai', 1], ['art', 0]].map(([name, depth]) => ({ name: name as string, depth: depth as number, description: '' })),
		hidden: [],
		renamed: {}
	};
	const EVERY = seriesRows([{ tag: 'ai', lines: [words('One')] }, { tag: 'indieweb', lines: [words('Two')] }, { tag: 'zines', lines: [words('Three')] }]);
	const names = (rows: OutlineLine[]) => rows.map((row) => `${row.depth} ${row.title}`);

	test('a series goes in or out with its lines and those under it', () => {
		expect(indented([A, 0, A, 0, B], 2, 2, 1, true)).toEqual([A, 0, B, 0, C]);
		expect(indented([A, 0, A, 0], 2, 2, 1)).toEqual([A, 0, A, 0]);
		expect(indented([A, 0, B, 0, C], 2, 2, -1, true)).toEqual([A, 0, A, 0, B]);
		expect(indented([A, 0], 0, 0, 1, true)).toEqual([A, 0]);
	});
	test('a series is dropped between series, as deep as those around it allow', () => {
		expect(spotFor([A, 0, A, 0], { from: 2, to: 4 }, 2, B, true)).toEqual({ gap: 2, depth: B });
		expect(spotFor([A, 0, B, A], { from: 3, to: 4 }, 1, A, true)).toEqual({ gap: 2, depth: B });
		expect(stepSpot([A, 0, A, 0], { from: 0, to: 2 }, 1, true)).toEqual({ gap: 4, depth: A });
	});
	test('the document shows the tags over each series, and gives the series back as they were', () => {
		const rows = nestedRows(EVERY, TREE);
		expect(names(rows)).toEqual(['-1 #technology', '-2 #web', '-3 #indieweb', '0 Two', '-2 #ai', '0 One', '-1 #zines', '0 Three']);
		const back = fromNested(rows, EVERY, TREE);
		expect(back.rows).toEqual(EVERY);
		expect(takeSteps(TREE, [{ nesting: back.nesting }])).toEqual(TREE);
	});
	test('moving a series in it moves the tag, and nothing not shown', () => {
		const rows = nestedRows(EVERY, TREE).map((row) => (row.title === '#zines' ? { ...row, depth: B } : row));
		const { nesting } = fromNested(rows, EVERY, TREE);
		expect(takeSteps(TREE, [{ nesting }]).tags.map((tag) => `${tag.depth} ${tag.name}`)).toEqual(['0 technology', '1 web', '2 indieweb', '2 atmosphere', '1 css', '1 ai', '1 zines', '0 art']);
	});
	test('a series with no name keeps its lines across views', () => {
		const rows = [...EVERY, words('', HEADING), words('Kept')];
		expect(fromNested(nestedRows(rows, TREE), rows, TREE).rows).toEqual(rows);
	});
	test('an outline pastes back nested', () => {
		const rows = nestedRows(EVERY, TREE);
		expect(rowsFromText(rowsToText(rows), [], 'nested').map((row) => row.depth)).toEqual(rows.map((row) => row.depth));
	});
	test('Enter on an empty line at the end of a series starts the next', () => {
		const editor = outliner([words('Gardens', HEADING), words('Soil'), words('Seeds', 1)]);
		act(editor, () => $lines()[2].selectEnd());
		for (let presses = 0; presses < 3; presses++) act(editor, () => $enter([], 'flat'));
		expect(shape(editor)).toEqual(['-1 Gardens', '0 Soil', '1 Seeds', '-1 ']);
		act(editor, () => $enter([], 'flat'));
		expect(shape(editor)).toHaveLength(4);
		act(editor, () => void $erase(true));
		expect(shape(editor).at(-1)).toBe('0 ');
	});
	test('an empty line between others stays one', () => {
		const editor = outliner([words('Gardens', HEADING), words('Soil'), words('Seeds')]);
		act(editor, () => $lines()[1].selectEnd());
		act(editor, () => $enter([], 'flat'));
		act(editor, () => $enter([], 'flat'));
		expect(shape(editor)).toEqual(['-1 Gardens', '0 Soil', '0 ', '0 ', '0 Seeds']);
	});
	test('New series takes the empty last line, and ## nests', () => {
		const editor = outliner([words('Gardens', HEADING), words('Soil'), words('')]);
		act(editor, () => $newSeries());
		expect(shape(editor)).toEqual(['-1 Gardens', '0 Soil', '-1 ']);
		const other = outliner([words('Gardens', HEADING), words('##')]);
		act(other, () => $lines()[1].selectEnd());
		act(other, () => void $makeHeading(true));
		expect(shape(other)).toEqual(['-1 Gardens', '-2 ']);
	});
	test('lines under a series with no name yet stay its own', () => {
		const editor = outliner([words('Gardens', HEADING), words('Soil'), words('', HEADING), words('Seeds'), words('', HEADING)]);
		expect(readRows(editor).map((row) => `${row.depth} ${row.title}`)).toEqual(['-1 Gardens', '0 Soil', '-1 ', '0 Seeds']);
	});
	test('a series there is already comes in with its lines once it is named', () => {
		const post = { ...words('Poem town'), ref: 'draft:d1', draft: true };
		const editor = outliner([words('Gardens', HEADING), words('Soil')]);
		act(editor, () => $newSeries([post]));
		act(editor, () => $lines()[2].select().insertText('e-ink'));
		expect(editor.getEditorState().read(() => $namedSeries(true))).toEqual(['gardens']);
		expect(editor.getEditorState().read(() => $namedSeries(false))).toEqual(['gardens', 'e-ink']);
		act(editor, () => $bringIn(['e-ink'], () => [words('One'), words('Two', 1), post]));
		expect(shape(editor)).toEqual(['-1 Gardens', '0 Soil', '-1 e-ink', '0 One', '1 Two', '0 Poem town']);
	});
});

describe('renaming what a line links', () => {
	const why: OutlineLine = { ref: '/2026/12/01/why/', title: 'Why I left', href: '/2026/12/01/why/', depth: 0, named: 'Why I left' };
	const poem: OutlineLine = { ref: 'draft:d1', title: 'Poem town', href: '/new/article/?draft=d1', draft: true, depth: 0, named: 'Poem town' };
	const note: OutlineLine = { ref: '/2026/12/02/note/', title: 'A note by its words', href: '/2026/12/02/note/', depth: 0 };
	/** Selects from one line's offset to another's. */
	const select = (from: number, start: number, to: number, end: number) => {
		const selection = $createRangeSelection();
		const text = (line: number) => $lines()[line].getFirstChildOrThrow().getKey();
		selection.anchor.set(text(from), start, 'text');
		selection.focus.set(text(to), end, 'text');
		$setSelection(selection);
	};
	const type = (words: string) => { const selection = $getSelection(); if ($isRangeSelection(selection)) selection.insertText(words); };

	test('writing in a title keeps the line on its post, and says what it was', () => {
		const editor = outliner([why, note]);
		act(editor, () => { $lines()[0].selectEnd(); type(' Squarespace'); });
		expect(readRows(editor)).toEqual([{ ...why, title: 'Why I left Squarespace' }, note]);
		expect(newTitles(readRows(editor))).toEqual([{ ref: why.ref, title: 'Why I left Squarespace' }]);
	});
	test('a title rubbed out is the one it was until another is written; Backspace again takes the line out', () => {
		const editor = outliner([why]);
		act(editor, () => { select(0, 0, 0, 10); type(''); });
		expect(readRows(editor)).toEqual([why]);
		act(editor, () => { $lines()[0].select(); type('Leaving'); });
		expect(readRows(editor)).toEqual([{ ...why, title: 'Leaving' }]);
		act(editor, () => { select(0, 0, 0, 7); type(''); });
		act(editor, () => { $lines()[0].select(); expect($erase(true)).toBe(true); });
		expect(readRows(editor)).toEqual([]);
	});
	test('Enter within a title starts a line after it rather than cut it', () => {
		const editor = outliner([why]);
		act(editor, () => { select(0, 3, 0, 3); $enter(POOL); });
		expect(shape(editor)).toEqual(['0 Why I left', '0 ']);
	});
	test('what is linked by its words is still one piece', () => {
		const editor = outliner([note]);
		act(editor, () => { $lines()[0].selectEnd(); expect($erase(true)).toBe(true); });
		expect(readRows(editor)).toEqual([]);
	});
	test('a selection over lines takes the links it touches whole, and never joins two titles', () => {
		const editor = outliner([why, words('Between'), poem, words('After')]);
		act(editor, () => { select(0, 3, 2, 4); expect($cutLines()).toBe(true); });
		expect(readRows(editor).map((row) => row.title)).toEqual(['After']);
		const kept = outliner([why, words('Between'), poem]);
		act(kept, () => { select(0, 10, 1, 3); expect($cutLines()).toBe(true); });
		expect(readRows(kept)).toEqual([why, words('ween'), poem]);
		const pressed = outliner([why, poem]);
		act(pressed, () => { select(0, 0, 1, 0); expect($cutLines()).toBe(false); type('Leaving'); });
		expect(readRows(pressed)).toEqual([{ ...why, title: 'Leaving' }, poem]);
		const plain = outliner([words('One'), words('Two')]);
		act(plain, () => { select(0, 1, 1, 1); expect($cutLines()).toBe(false); });
	});
	test('once saved, the new title is the one it has', () => {
		const editor = outliner([poem]);
		act(editor, () => { $lines()[0].selectEnd(); type(', again'); });
		const titles = newTitles(readRows(editor));
		act(editor, () => $titled(titles));
		expect(newTitles(readRows(editor))).toEqual([]);
		expect(titled([poem, why], titles)).toEqual([{ ...poem, title: 'Poem town, again', named: 'Poem town, again' }, why]);
	});
});

describe('two drafts made one', () => {
	const draft = (id: string, title: string, depth = 0): OutlineLine => ({ ref: `draft:${id}`, title, named: title, draft: true, href: `/new/article/?draft=${id}`, depth });
	const change = { from: 'draft:b', into: 'draft:a', as: draft('a', 'A / B') };
	const heading = (name: string): OutlineLine => ({ ref: `/tags/${name}/`, title: `#${name}`, href: `/tags/${name}/`, depth: HEADING });
	const rows = [heading('one'), draft('a', 'A'), draft('b', 'B'), words('under', 1), heading('two'), draft('b', 'B')];

	test('in the document as in its rows, series by series', () => {
		const after = combinedRows(rows, change);
		expect(after.map((row) => `${row.depth} ${row.title}`)).toEqual(['-1 #one', '0 A / B', '0 under', '-1 #two', '0 A / B']);
		const editor = outliner(rows);
		combine(editor, change);
		expect(readRows(editor).map(({ ref, title, named, depth }) => ({ ref, title, named, depth }))).toEqual(after.map(({ ref, title, named, depth }) => ({ ref, title, named, depth })));
		// What was saved changed the same way, so there is nothing to save.
		expect(seriesChange(after, readRows(editor))).toBeNull();
	});
	test('the one gone can’t be linked again', () => {
		const pool = combinedPool([{ ref: 'draft:a', title: 'A', tags: ['x'] }, { ref: 'draft:b', title: 'B', tags: ['x', 'y'] }], change);
		expect(pool).toEqual([{ ref: 'draft:a', title: 'A / B', named: 'A / B', href: '/new/article/?draft=a', tags: ['x', 'y'] }]);
	});
});

describe('renaming tags', () => {
	const rows = seriesRows([{ tag: 'ai', lines: [words('a')] }, { tag: 'art', lines: [{ ref: '/tags/ai/', title: '#ai', href: '/tags/ai/', depth: 0 }] }]);

	test('writing in a series’ name renames its tag everywhere it is, which goes by its old name until a save', async () => {
		const editor = outliner(withNames(rows, {}));
		registerOutliner(editor, { headings: 'flat', pool: () => [] });
		act(editor, () => { const line = $lines()[0].selectEnd(); line.insertText('s'); });
		await Promise.resolve();
		const now = readRows(editor);
		expect(now.map((row) => row.title)).toEqual(['#ais', 'a', '#art', '#ais']);
		expect(newNames(now)).toEqual({ ai: 'ais' });
		expect(newTitles(now)).toEqual([]);
		expect(plainNames(now)).toEqual(rows);
		expect(seriesChange(rows, plainNames(now))).toBeNull();
		expect(withNames(plainNames(now), newNames(now))).toEqual(now);
		expect(renamedTags(rows, { ai: 'ais' }).map((row) => [row.ref, row.title])).toEqual([['/tags/ais/', '#ais'], ['', 'a'], ['/tags/art/', '#art'], ['/tags/ais/', '#ais']]);
	});
	test('a name with nothing left, or only its #, is the one there was', () => {
		const [ai] = withNames(rows, {});
		expect(newNames([{ ...ai, title: '#' }, { ...ai, title: ' ai ' }])).toEqual({});
		expect(newNames([ai], { ai: 'x', art: 'design' })).toEqual({ art: 'design' });
	});
});
