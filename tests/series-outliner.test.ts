import { describe, expect, test } from 'bun:test';
import { $getRoot, $getSelection, type LexicalEditor } from 'lexical';
import { $choose, $enter, $erase, $indent, $linkMade, $moveLines, $paste, $step, createOutliner, readRows, writeRows } from '../src/lib/series-outliner/editor';
import { $lines, $linkOf, $settleLine, LineNode } from '../src/lib/series-outliner/nodes';
import { carried, editOver, find, HEADING, indented, nested, rowsFromText, rowsToText, seriesChange, seriesParts, seriesRows, spotFor, stepSpot, withDrafts } from '../src/lib/series-outliner/rows';
import type { OutlineCandidate, OutlineLine } from '../src/lib/tag-outline';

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
		expect(rowsFromText('# e-ink\n- One\n# New one', POOL, true).map((row) => [row.depth, row.title])).toEqual([[HEADING, '#e-ink'], [0, 'One'], [HEADING, 'New one']]);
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
