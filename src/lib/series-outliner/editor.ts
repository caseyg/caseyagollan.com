import { createEmptyHistoryState, registerHistory } from '@lexical/history';
import { registerPlainText } from '@lexical/plain-text';
import { mergeRegister } from '@lexical/utils';
import {
	$createTextNode, $getRoot, $getSelection, $isRangeSelection, $setSelection, COMMAND_PRIORITY_HIGH, CONTROLLED_TEXT_INSERTION_COMMAND, COPY_COMMAND, createEditor, CUT_COMMAND,
	DELETE_CHARACTER_COMMAND, HISTORY_MERGE_TAG, INSERT_LINE_BREAK_COMMAND, INSERT_PARAGRAPH_COMMAND, KEY_DOWN_COMMAND, PASTE_COMMAND, TextNode, type LexicalEditor
} from 'lexical';
import type { OutlineCandidate, OutlineLine } from '../tag-outline';
import { $createLine, $fillLine, $isLine, $isLink, $lineOf, $lines, $linkOf, $row, $rowLine, $selected, $settleLine, LineNode, OUTLINER_NODES } from './nodes';
import { carried, exactly, HEADING, indented, linkedLine, lineWords, nested, rowsFromText, rowsToText, stepSpot, withDrafts, type Range, type Spot } from './rows';

export interface OutlinerOptions {
	/** The document holds every series, each under its own heading. */
	headings: boolean;
	/** Everything a line can link. */
	pool: () => readonly OutlineCandidate[];
	/** The suggestions have this key: Enter and Tab choose one, arrows move among them, Escape closes them. */
	menuTakes?: (event: KeyboardEvent) => boolean;
}

export function createOutliner(onError: (error: Error) => void = (error) => { throw error; }): LexicalEditor {
	return createEditor({ namespace: 'series-outliner', nodes: OUTLINER_NODES, onError });
}

/** The document as rows, lines with nothing on them left out. */
export function readRows(editor: LexicalEditor): OutlineLine[] {
	return editor.getEditorState().read(() => {
		const rows = $lines().map($row).filter((row) => row.title);
		const depths = nested(rows.map((row) => row.depth));
		return rows.map((row, index) => ({ ...row, depth: depths[index] }));
	});
}

/** Puts `rows` in the editor as where it starts, which undo doesn't go behind. */
export function writeRows(editor: LexicalEditor, rows: readonly OutlineLine[]) {
	editor.update(() => {
		const root = $getRoot().clear();
		$setSelection(null);
		root.append(...(rows.length ? rows.map($rowLine) : [$createLine(0)]));
	}, { discrete: true, tag: HISTORY_MERGE_TAG });
}

const depthsOf = (lines: LineNode[]) => lines.map((line) => line.getDepth());

/** Tab and Shift+Tab. */
export function $indent(step: 1 | -1) {
	const touched = $selected();
	if (!touched) return;
	const next = indented(depthsOf(touched.lines), touched.first, touched.last, step);
	touched.lines.forEach((line, index) => line.setDepth(next[index]));
}

/** Moves the lines of `range` to `spot`, keeping how they nest among themselves. */
export function $moveLines(range: Range, spot: Spot) {
	const lines = $lines();
	const moved = lines.slice(range.from, range.to);
	const change = spot.depth === HEADING ? 0 : spot.depth - moved[0].getDepth();
	const target = lines[spot.gap];
	const selection = $getSelection()?.clone() ?? null;
	if (!target) $getRoot().append(...moved);
	else if (!moved.some((line) => line.is(target))) for (const line of moved) target.insertBefore(line, false);
	if (change) for (const line of moved) line.setDepth(Math.max(0, line.getDepth() + change));
	if (selection) $setSelection(selection);
}

/** The lines a move of the selection carries. */
export function $selectedRange(): Range | null {
	const touched = $selected();
	return touched && carried(depthsOf(touched.lines), touched.first, touched.last);
}

/** Option+Up and Option+Down. */
export function $step(direction: 1 | -1) {
	const range = $selectedRange();
	const spot = range && stepSpot(depthsOf($lines()), range, direction);
	if (range && spot) $moveLines(range, spot);
}

/** The line the cursor is on, when nothing is selected. */
export function $cursorLine(): LineNode | null {
	const selection = $getSelection();
	return $isRangeSelection(selection) && selection.isCollapsed() ? $lineOf(selection.anchor.getNode()) : null;
}

/** How far into its line the cursor is. */
export function $cursorOffset(line: LineNode): number {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return 0;
	const { anchor } = selection;
	const node = anchor.getNode();
	if (node.is(line)) return line.getChildren().slice(0, anchor.offset).reduce((size, child) => size + child.getTextContentSize(), 0);
	return node.getPreviousSiblings().reduce((size, child) => size + child.getTextContentSize(), 0) + anchor.offset;
}

/** What can go on a line of words: a series' line takes a tag, any other a draft. */
const drafts = (one: OutlineCandidate) => !!one.draft;
const tags = (one: OutlineCandidate) => one.ref.startsWith('/tags/');

/** Words that are exactly the title of something there is become the link to it. `[[` and `#` can name anything. */
export function $linkExact(line: LineNode, pool: readonly OutlineCandidate[]) {
	if ($linkOf(line)) return;
	const text = line.getTextContent();
	const heading = line.getDepth() === HEADING;
	const among = heading || /^\s*#[^\s#]/.test(text) ? tags : /^\s*\[\[/.test(text) ? () => true : drafts;
	const words = lineWords(text);
	const found = exactly(pool.filter(among), heading ? `#${words.replace(/^#/, '')}` : words);
	if (found) $fillLine(line, linkedLine(found, line.getDepth()));
}

/** Links `one` from the line the cursor is on. Words before the `[[` keep the line, and the link takes the next. */
export function $choose(one: OutlineCandidate) {
	const line = $cursorLine();
	if (!line) return;
	const text = line.getTextContent();
	const mark = text.lastIndexOf('[[', $cursorOffset(line));
	const before = mark > 0 && !$linkOf(line) ? lineWords(text.slice(0, mark)) : '';
	let target = line;
	if (before) {
		$fillLine(line, { ref: '', title: before, depth: line.getDepth() });
		target = line.insertNewAfter($getSelection() as never, false);
	}
	$fillLine(target, linkedLine(one, target.getDepth()));
	target.selectEnd();
}

/** Lines of words that are drafts now become the links to them, wherever the cursor is. */
export function $linkMade(made: readonly OutlineCandidate[]) {
	const at = $cursorLine();
	for (const line of $lines()) {
		const row = $row(line);
		const [now] = withDrafts([row], made);
		if (now === row) continue;
		$fillLine(line, now);
		if (at?.is(line)) line.selectEnd();
	}
}

/** Enter: a new line under this one. An empty line steps out instead, until it is at the top. */
export function $enter(pool: readonly OutlineCandidate[]) {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return;
	if (!selection.isCollapsed()) selection.removeText();
	const line = $cursorLine();
	if (!line) return;
	const size = line.getTextContentSize();
	const depth = line.getDepth();
	if (!size && depth > 0) {
		line.setDepth(depth - 1);
		return;
	}
	const offset = $cursorOffset(line);
	const link = $linkOf(line);
	if (offset === 0 && size) {
		line.insertBefore($createLine(depth === HEADING ? 0 : depth));
		return;
	}
	const own = depth === HEADING ? 0 : depth;
	if (link || offset >= size) {
		if (!link) $linkExact(line, pool);
		// A line with others under it opens the first of them.
		const below = line.getNextSibling();
		const next = $createLine($isLine(below) ? Math.max(own, below.getDepth()) : own);
		line.insertAfter(next);
		next.select();
		return;
	}
	const text = line.getTextContent();
	$fillLine(line, { ref: '', title: text.slice(0, offset).trimEnd(), depth });
	const next = $createLine(own).append($createTextNode(text.slice(offset).trimStart()));
	line.insertAfter(next);
	next.selectStart();
}

/** Backspace and Delete where a line begins or ends, or beside a link. False leaves it to the editor. */
export function $erase(backward: boolean): boolean {
	const line = $cursorLine();
	if (!line) return false;
	const size = line.getTextContentSize();
	const offset = $cursorOffset(line);
	const link = $linkOf(line);
	if (link && (backward ? offset > 0 : offset < size)) {
		link.remove();
		line.select();
		return true;
	}
	if (backward ? offset > 0 : offset < size) return false;
	if (backward && line.getDepth() === HEADING) {
		// A series' name goes back to being an ordinary line.
		if ($isLine(line.getPreviousSibling()) || !size) line.setDepth(0);
		return true;
	}
	if (backward && line.getDepth() > 0) {
		$indent(-1);
		return true;
	}
	const other = backward ? line.getPreviousSibling() : line.getNextSibling();
	if (!$isLine(other)) return true;
	const [upper, lower] = backward ? [other, line] : [line, other];
	if (!lower.getTextContentSize()) {
		lower.remove();
		upper.selectEnd();
	} else if (!upper.getTextContentSize()) {
		// An empty line goes, and the one after it keeps its place.
		upper.remove();
		lower.selectStart();
	} else if ($linkOf(upper) || $linkOf(lower) || lower.getDepth() === HEADING || upper.getDepth() === HEADING) {
		if (backward) upper.selectEnd();
		else lower.selectStart();
	} else return false;
	return true;
}

/** `# ` at the start of a line makes it a series' own line, where the document holds them. */
export function $makeHeading(): boolean {
	const line = $cursorLine();
	if (!line || line.getDepth() === HEADING || $linkOf(line) || !/^#\s*$/.test(line.getTextContent().slice(0, $cursorOffset(line)))) return false;
	const rest = line.getTextContent().slice($cursorOffset(line)).trim();
	line.setDepth(HEADING);
	$fillLine(line, { ref: '', title: rest, depth: HEADING });
	if (rest) line.selectStart();
	else line.select();
	return true;
}

/** The selection as rows, words cut where it starts and ends; null when it is only part of one line's words. */
export function $copyRows(): OutlineLine[] | null {
	const selection = $getSelection();
	const touched = $selected(selection);
	if (!$isRangeSelection(selection) || !touched || selection.isCollapsed()) return null;
	const { lines, first, last } = touched;
	if (first === last && !$linkOf(lines[first])) return null;
	const points = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
	return lines.slice(first, last + 1).flatMap((line, index, all) => {
		const row = $row(line);
		if (row.ref) return [row];
		const text = line.getTextContent();
		const from = index === 0 && points[0].type === 'text' ? points[0].offset : 0;
		const to = index === all.length - 1 && points[1].type === 'text' && $lineOf(points[1].getNode())?.is(line) ? points[1].offset : text.length;
		const title = lineWords(text.slice(from, to));
		return title ? [{ ...row, title }] : [];
	});
}

/** Pasted text: several lines, or a link, come in as lines; a few words go where the cursor is. */
export function $paste(text: string, pool: readonly OutlineCandidate[], headings: boolean): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;
	const rows = rowsFromText(text, pool, headings);
	if (!rows.length) return true;
	if (!selection.isCollapsed()) selection.removeText();
	if (rows.length === 1 && !rows[0].ref && rows[0].depth !== HEADING) {
		($getSelection() as typeof selection).insertText(rows[0].title);
		return true;
	}
	let at = $cursorLine();
	if (!at) return false;
	const base = Math.max(0, at.getDepth());
	const empty = !at.getTextContentSize() && at.getDepth() !== HEADING ? at : null;
	for (const row of rows) {
		const line = $rowLine(row.depth === HEADING ? row : { ...row, depth: base + row.depth });
		at.insertAfter(line);
		at = line;
	}
	empty?.remove();
	at.selectEnd();
	return true;
}

/** A line's link marked related, or part of the series again. */
export function $relate(line: LineNode) {
	const link = $linkOf(line);
	if (!link) return;
	const { related, ...rest } = link.getLink();
	link.setLink(related ? rest : { ...rest, related: true });
}

/** A cursor inside a link goes to the end it was heading for: a link is one piece. */
function $leaveLink(before: { key: string; offset: number } | null): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
	const node = selection.anchor.getNode();
	const { offset } = selection.anchor;
	const size = node.getTextContentSize();
	if (!$isLink(node) || offset === 0 || offset === size) return false;
	const from = before?.key === node.getKey() ? before.offset : null;
	const start = from === size ? true : from === 0 ? false : offset < size / 2;
	if (start) node.select(0, 0);
	else node.select(size, size);
	return true;
}

/** Everything the outliner answers to. Returns how to take it down. */
export function registerOutliner(editor: LexicalEditor, { headings, pool, menuTakes = () => false }: OutlinerOptions): () => void {
	let cursor: { key: string; offset: number } | null = null;
	const enter = () => {
		$enter(pool());
		return true;
	};
	return mergeRegister(
		registerPlainText(editor),
		registerHistory(editor, createEmptyHistoryState(), 300),
		editor.registerNodeTransform(LineNode, $settleLine),
		editor.registerUpdateListener(({ editorState, tags }) => {
			const inside = editorState.read(() => {
				const selection = $getSelection();
				if (!$isRangeSelection(selection) || !selection.isCollapsed()) return null;
				const node = selection.anchor.getNode();
				return { key: node.getKey(), offset: selection.anchor.offset, mid: $isLink(node) && selection.anchor.offset > 0 && selection.anchor.offset < node.getTextContentSize() };
			});
			if (inside?.mid && !tags.has('leave-link')) {
				const before = cursor;
				editor.update(() => void $leaveLink(before), { tag: ['leave-link', HISTORY_MERGE_TAG] });
			} else cursor = inside;
			// An emptied document still has a line to write on.
			if (editorState.read(() => $getRoot().isEmpty())) editor.update(() => void $getRoot().append($createLine(0)).selectEnd(), { tag: HISTORY_MERGE_TAG });
		}),
		editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
			if (event.isComposing) return false;
			if (menuTakes(event)) return true;
			const plain = !event.metaKey && !event.ctrlKey;
			if (event.key === 'Tab' && plain && !event.altKey) {
				event.preventDefault();
				$indent(event.shiftKey ? -1 : 1);
				return true;
			}
			if (event.altKey && plain && !event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
				event.preventDefault();
				$step(event.key === 'ArrowUp' ? -1 : 1);
				return true;
			}
			// Saving with ⌘↵ is the page's.
			return event.key === 'Enter' && !plain;
		}, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(INSERT_PARAGRAPH_COMMAND, enter, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(INSERT_LINE_BREAK_COMMAND, enter, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(DELETE_CHARACTER_COMMAND, $erase, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(CONTROLLED_TEXT_INSERTION_COMMAND, (input) => {
			// Typed with the cursor inside a link: it goes beside it, never over it.
			$leaveLink(null);
			const text = typeof input === 'string' ? input : input.data;
			return headings && text === ' ' && $makeHeading();
		}, COMMAND_PRIORITY_HIGH),
		// The browser puts a space in itself, so the mark is read once it has. Typing changes the words, not the line.
		editor.registerNodeTransform(TextNode, (words) => {
			const line = words.getParent();
			if (headings && $isLine(line) && line.getDepth() !== HEADING && !$linkOf(line) && /^#\s/.test(line.getTextContent()) && $cursorLine()?.is(line)) $makeHeading();
		}),
		editor.registerCommand(COPY_COMMAND, (event) => $copied(event), COMMAND_PRIORITY_HIGH),
		editor.registerCommand(CUT_COMMAND, (event) => {
			if (!$copied(event)) return false;
			const touched = $selected();
			const selection = $getSelection();
			if ($isRangeSelection(selection)) selection.removeText();
			// Whole lines cut leave no empty line behind.
			const line = $cursorLine();
			if (line && !line.getTextContentSize() && touched && touched.lines.length > 1) $erase(true);
			return true;
		}, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(PASTE_COMMAND, (event) => {
			const data = 'clipboardData' in event ? (event as ClipboardEvent).clipboardData : null;
			if (!data) return false;
			event.preventDefault();
			return $paste(data.getData('text/plain'), pool(), headings);
		}, COMMAND_PRIORITY_HIGH)
	);
}

function $copied(event: ClipboardEvent | KeyboardEvent | null): boolean {
	const data = event && 'clipboardData' in event ? event.clipboardData : null;
	const rows = data && $copyRows();
	if (!data || !rows?.length) return false;
	event!.preventDefault();
	data.setData('text/plain', rowsToText(rows));
	return true;
}
