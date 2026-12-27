import { createEmptyHistoryState, registerHistory } from '@lexical/history';
import { registerPlainText } from '@lexical/plain-text';
import { mergeRegister } from '@lexical/utils';
import {
	$createTextNode, $getRoot, $getSelection, $isRangeSelection, $isTextNode, $setSelection, COMMAND_PRIORITY_HIGH, CONTROLLED_TEXT_INSERTION_COMMAND, COPY_COMMAND, createEditor, CUT_COMMAND,
	CLEAR_HISTORY_COMMAND, DELETE_CHARACTER_COMMAND, DELETE_LINE_COMMAND, DELETE_WORD_COMMAND, HISTORY_MERGE_TAG, INSERT_LINE_BREAK_COMMAND, INSERT_PARAGRAPH_COMMAND, KEY_DOWN_COMMAND, PASTE_COMMAND, REMOVE_TEXT_COMMAND, TextNode, type LexicalEditor, type PointType
} from 'lexical';
import { sameRef, type CombinedDrafts, type NewTitle, type OutlineCandidate, type OutlineLine } from '../tag-outline';
import { tagKey } from '../tag-tree';
import { $createLine, $drawSeries, $fillLine, $isLine, $isNamed, $isPiece, $lineOf, $lines, $linkOf, $row, $rowLine, $selected, $settleLine, $tagOf, LineNode, OUTLINER_NODES } from './nodes';
import { carried, combineRows, exactly, HEADING, headingAt, indented, isHeading, levelOf, linkedLine, lineWords, nested, rowsFromText, rowsToText, stepSpot, withDrafts, type Headings, type Range, type Spot } from './rows';

export interface OutlinerOptions {
	/** The document holds every series, each under its own heading, and whether they nest in one another. */
	headings: Headings;
	/** Everything a line can link. */
	pool: () => readonly OutlineCandidate[];
	/** The suggestions have this key: Enter and Tab choose one, arrows move among them, Escape closes them. */
	menuTakes?: (event: KeyboardEvent) => boolean;
	/** Shift+Enter on a series' name: true when that opens what is under it. */
	ondescribe?: (line: LineNode) => boolean;
	/** What is drawn under each series' name, as `$drawSeries` takes it. */
	about?: () => Parameters<typeof $drawSeries>[1];
}

export function createOutliner(onError: (error: Error) => void = (error) => { throw error; }): LexicalEditor {
	return createEditor({ namespace: 'series-outliner', nodes: OUTLINER_NODES, onError });
}

/** The document as rows, lines with nothing on them left out; a series with no name yet stays while it has lines, which would otherwise fall to the one before. */
export function readRows(editor: LexicalEditor): OutlineLine[] {
	return editor.getEditorState().read(() => {
		const all = $lines().map($row);
		const rows = all.filter((row, index) => row.title || (isHeading(row.depth) && all.slice(index + 1).find((below) => below.title || isHeading(below.depth))?.depth! >= 0));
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
export function $indent(step: 1 | -1, nest = false) {
	const touched = $selected();
	if (!touched) return;
	const next = indented(depthsOf(touched.lines), touched.first, touched.last, step, nest);
	touched.lines.forEach((line, index) => line.setDepth(next[index]));
}

/** Moves the lines of `range` to `spot`, keeping how they nest among themselves. */
export function $moveLines(range: Range, spot: Spot) {
	const lines = $lines();
	const moved = lines.slice(range.from, range.to);
	const change = spot.depth - moved[0].getDepth();
	const series = isHeading(spot.depth);
	const target = lines[spot.gap];
	const selection = $getSelection()?.clone() ?? null;
	if (!target) $getRoot().append(...moved);
	else if (!moved.some((line) => line.is(target))) for (const line of moved) target.insertBefore(line, false);
	if (change) for (const line of moved) if (isHeading(line.getDepth()) === series) line.setDepth(line.getDepth() + change);
	if (selection) $setSelection(selection);
}

/** The lines a move of the selection carries. */
export function $selectedRange(): Range | null {
	const touched = $selected();
	return touched && carried(depthsOf(touched.lines), touched.first, touched.last);
}

/** Option+Up and Option+Down. */
export function $step(direction: 1 | -1, nest = false) {
	const range = $selectedRange();
	const spot = range && stepSpot(depthsOf($lines()), range, direction, nest);
	if (range && spot) $moveLines(range, spot);
}

/** The line the cursor is on, when nothing is selected. */
export function $cursorLine(): LineNode | null {
	const selection = $getSelection();
	return $isRangeSelection(selection) && selection.isCollapsed() ? $lineOf(selection.anchor.getNode()) : null;
}

/** The cursor this far into a line's words. */
export function $putCursor(line: LineNode, offset: number) {
	const text = line.getFirstChild();
	const at = Math.min(offset, line.getTextContentSize());
	if ($isTextNode(text)) text.select(at, at);
	else line.select();
}

/** How far into its line the cursor is. */
export function $cursorOffset(line: LineNode): number {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return 0;
	return $offsetIn(line, selection.anchor);
}
function $offsetIn(line: LineNode, point: PointType): number {
	const node = point.getNode();
	if (node.is(line)) return line.getChildren().slice(0, point.offset).reduce((size, child) => size + child.getTextContentSize(), 0);
	return node.getPreviousSiblings().reduce((size, child) => size + child.getTextContentSize(), 0) + point.offset;
}

/** What can go on a line of words: a series' line takes a tag, any other a draft. */
const drafts = (one: OutlineCandidate) => !!one.draft;
const tags = (one: OutlineCandidate) => one.ref.startsWith('/tags/');

/** Words that are exactly the title of something there is become the link to it. `[[` and `#` can name anything. */
export function $linkExact(line: LineNode, pool: readonly OutlineCandidate[]) {
	if ($linkOf(line)) return;
	const text = line.getTextContent();
	const heading = isHeading(line.getDepth());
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

/** Posts and drafts renamed: these are the titles they have now, whatever has been written since. */
export function $titled(titles: readonly NewTitle[]) {
	const byRef = new Map(titles.map((one) => [sameRef(one.ref), one.title]));
	for (const line of $lines()) {
		const link = $linkOf(line);
		const named = link && $isNamed(line) ? byRef.get(sameRef(link.ref)) : undefined;
		if (link && named !== undefined) line.setLink({ ...link, named });
	}
}

/** Two drafts are one now, on every line that linked either. Undo doesn't go behind it: one of them is no more. */
export function combine(editor: LexicalEditor, change: CombinedDrafts<OutlineLine>) {
	editor.dispatchCommand(CLEAR_HISTORY_COMMAND, undefined);
	editor.update(() => {
		$setSelection(null);
		const lines = $lines();
		const before = lines.map($row);
		combineRows(before, change).forEach((row, index) => {
			if (!row) lines[index].remove();
			else if (row !== before[index]) {
				lines[index].setDepth(row.depth);
				if (row.ref === change.as.ref) $fillLine(lines[index], row);
			}
		});
	}, { discrete: true, tag: HISTORY_MERGE_TAG });
}

/** Other lines that link what the cursor's line does, by another title than is written there. */
function $unlike(): LineNode[] {
	const line = $cursorLine();
	if (!line || !$isNamed(line)) return [];
	const { ref, title } = $row(line);
	return $lines().filter((one) => !one.is(line) && $isNamed(one) && sameRef($linkOf(one)!.ref) === sameRef(ref) && $row(one).title !== title);
}

/**
 * Takes out a selection over several lines, where the first or last links something: a link the
 * selection touches goes whole, so no title is cut short or run into the next. False leaves it to the editor.
 */
export function $cutLines(): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || selection.isCollapsed()) return false;
	const all = $lines();
	const [start, end] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
	const place = (point: PointType): { line: LineNode; offset: number } | null => {
		const line = $lineOf(point.getNode());
		if (line) return { line, offset: $offsetIn(line, point) };
		// Between lines, as when all is selected.
		const [after, last] = [all[point.offset], all.at(-1)];
		return after ? { line: after, offset: 0 } : last ? { line: last, offset: last.getTextContentSize() } : null;
	};
	const [from, to] = [place(start), place(end)];
	if (!from || !to || from.line.is(to.line) || (!$linkOf(from.line) && !$linkOf(to.line))) return false;
	// A title pressed three times is selected up to the start of the next line, which is no part of it.
	if ($isNamed(from.line) && to.offset === 0 && from.offset < from.line.getTextContentSize() && from.line.getNextSibling()?.is(to.line)) {
		const text = from.line.getFirstDescendant() as TextNode;
		text.select(from.offset, text.getTextContentSize());
		return false;
	}
	for (const line of all.slice(all.findIndex((one) => one.is(from.line)) + 1, all.findIndex((one) => one.is(to.line)))) line.remove();
	const keep = (line: LineNode, whole: boolean, words: string) => {
		if ($linkOf(line) ? !whole : line.getTextContent() !== words) $fillLine(line, { ref: '', title: $linkOf(line) ? '' : words, depth: line.getDepth() });
		return line.getTextContentSize() > 0;
	};
	const size = from.line.getTextContentSize();
	const upper = keep(from.line, size > 0 && from.offset >= size, from.line.getTextContent().slice(0, from.offset));
	const lower = keep(to.line, to.offset === 0, to.line.getTextContent().slice(to.offset));
	if (!lower) to.line.remove();
	if (lower && !upper) {
		from.line.remove();
		to.line.selectStart();
	} else from.line.selectEnd();
	return true;
}

/** The series' line a line is under, or is. */
function $headingOver(line: LineNode): LineNode | null {
	for (let at: LineNode | null = line; at; at = at.getPreviousSibling() as LineNode | null) if (isHeading(at.getDepth())) return at;
	return null;
}

/** Puts a new series after the last, its name to be typed, with these lines under it. */
export function $newSeries(lines: readonly OutlineLine[] = []) {
	const last = $lines().at(-1);
	const line = last && !last.getTextContentSize() && !$linkOf(last) ? last : $createLine();
	if (!line.is(last ?? null)) $getRoot().append(line);
	line.setDepth(HEADING);
	$getRoot().append(...lines.map($rowLine));
	line.select();
}

/** The series the document names, lower case. With `typing`, not a name of words alone that the cursor is still on. */
export function $namedSeries(typing: boolean): string[] {
	const at = $cursorLine();
	return $lines().flatMap((line) => {
		if (!isHeading(line.getDepth()) || (typing && at?.is(line) && !$linkOf(line))) return [];
		return tagKey($tagOf(line)) || [];
	});
}

/** Puts the lines each of these series holds already first under its name, leaving out those that are there. */
export function $bringIn(series: readonly string[], held: (tag: string) => readonly OutlineLine[]) {
	for (const line of $lines()) {
		const key = isHeading(line.getDepth()) ? tagKey($tagOf(line)) : '';
		if (!key || !series.includes(key)) continue;
		const lines = held(key);
		// What stands under the name already gives way to the same line in its place.
		for (let below = line.getNextSibling(); $isLine(below) && !isHeading(below.getDepth()); ) {
			const next = below.getNextSibling();
			const ref = $row(below).ref;
			if (ref && lines.some((one) => sameRef(one.ref) === sameRef(ref))) below.remove();
			below = next;
		}
		for (const row of [...lines].reverse()) line.insertAfter($rowLine(row), false);
	}
}

/** Enter: a new line under this one. An empty line steps out instead, until it is at the top; there, at the end of a series, it starts the next. */
export function $enter(pool: readonly OutlineCandidate[], headings: Headings = false) {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return;
	if (!selection.isCollapsed() && !$cutLines()) selection.removeText();
	const line = $cursorLine();
	if (!line) return;
	const size = line.getTextContentSize();
	const depth = line.getDepth();
	if (!size) line.setLink(null);
	if (!size && depth > 0) {
		line.setDepth(depth - 1);
		return;
	}
	if (!size && headings) {
		const below = line.getNextSibling();
		// A series with no name yet waits for one.
		if (isHeading(depth)) return;
		if (depth === 0 && (!$isLine(below) || isHeading(below.getDepth()))) {
			const over = $headingOver(line);
			line.setDepth(over ? over.getDepth() : HEADING);
			return;
		}
	}
	const offset = $cursorOffset(line);
	const link = $linkOf(line);
	if (offset === 0 && size) {
		line.insertBefore($createLine(isHeading(depth) ? 0 : depth));
		return;
	}
	const own = isHeading(depth) ? 0 : depth;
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

/** Backspace and Delete where a line begins or ends, beside a link that is one piece, or where a title was rubbed out. False leaves it to the editor. */
export function $erase(backward: boolean, nest = false): boolean {
	const line = $cursorLine();
	if (!line) return false;
	const size = line.getTextContentSize();
	const offset = $cursorOffset(line);
	if ($linkOf(line) && ($isNamed(line) ? !size : backward ? offset > 0 : offset < size)) {
		$fillLine(line, { ref: '', title: '', depth: line.getDepth() });
		line.select();
		return true;
	}
	if (backward ? offset > 0 : offset < size) return false;
	if (backward && isHeading(line.getDepth())) {
		if (nest && levelOf(line.getDepth())) {
			$indent(-1, nest);
			return true;
		}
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
	} else if ($linkOf(upper) || $linkOf(lower) || isHeading(lower.getDepth()) || isHeading(upper.getDepth())) {
		if (backward) upper.selectEnd();
		else lower.selectStart();
	} else return false;
	return true;
}

/** `# ` at the start of a line makes it a series' own line, where the document holds them; `## ` one nested in the series above, where they nest. */
export function $makeHeading(nest = false): boolean {
	const line = $cursorLine();
	if (!line || isHeading(line.getDepth()) || $linkOf(line)) return false;
	const marks = /^(#{1,6})\s*$/.exec(line.getTextContent().slice(0, $cursorOffset(line)));
	if (!marks) return false;
	const rest = line.getTextContent().slice($cursorOffset(line)).trim();
	const depth = headingAt(nest ? marks[1].length - 1 : 0);
	line.setDepth(depth);
	$fillLine(line, { ref: '', title: rest, depth });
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
	const points = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
	if (first === last && (!$linkOf(lines[first]) || ($isNamed(lines[first]) && points[1].offset - points[0].offset < lines[first].getTextContentSize() && points[0].type === 'text' && points[1].type === 'text'))) return null;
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
export function $paste(text: string, pool: readonly OutlineCandidate[], headings: Headings): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;
	const rows = rowsFromText(text, pool, headings);
	if (!rows.length) return true;
	if (!selection.isCollapsed() && !$cutLines()) selection.removeText();
	if (rows.length === 1 && !rows[0].ref && !isHeading(rows[0].depth)) {
		($getSelection() as typeof selection).insertText(rows[0].title);
		return true;
	}
	let at = $cursorLine();
	if (!at) return false;
	const base = Math.max(0, at.getDepth());
	const empty = !at.getTextContentSize() && !isHeading(at.getDepth()) ? at : null;
	for (const row of rows) {
		const line = $rowLine(isHeading(row.depth) ? row : { ...row, depth: base + row.depth });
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
	const { related, ...rest } = link;
	line.setLink(related ? rest : { ...rest, related: true });
}

/** A cursor inside a link that is one piece goes to the end it was heading for. */
function $leaveLink(before: { key: string; offset: number } | null): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || !selection.isCollapsed()) return false;
	const node = selection.anchor.getNode();
	const { offset } = selection.anchor;
	const size = node.getTextContentSize();
	if (!$isPiece(node) || offset === 0 || offset === size) return false;
	const from = before?.key === node.getKey() ? before.offset : null;
	const start = from === size ? true : from === 0 ? false : offset < size / 2;
	if (start) node.select(0, 0);
	else node.select(size, size);
	return true;
}

/** Everything the outliner answers to. Returns how to take it down. */
export function registerOutliner(editor: LexicalEditor, { headings, pool, menuTakes = () => false, about, ondescribe }: OutlinerOptions): () => void {
	let cursor: { key: string; offset: number } | null = null;
	const nest = headings === 'nested';
	const enter = () => {
		$enter(pool(), headings);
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
				return { key: node.getKey(), offset: selection.anchor.offset, mid: $isPiece(node) && selection.anchor.offset > 0 && selection.anchor.offset < node.getTextContentSize() };
			});
			if (inside?.mid && !tags.has('leave-link')) {
				const before = cursor;
				editor.update(() => void $leaveLink(before), { tag: ['leave-link', HISTORY_MERGE_TAG] });
			} else cursor = inside;
			if (headings) {
				// A series taken out leaves those nested in it no deeper than the one now over them.
				const depths = editorState.read(() => depthsOf($lines()));
				const fits = nested(depths);
				if (fits.some((depth, index) => depth !== depths[index])) editor.update(() => $lines().forEach((line, index) => line.setDepth(fits[index])), { tag: HISTORY_MERGE_TAG });
				editorState.read(() => $drawSeries(editor, about?.()));
			}
			// What is linked twice has one title.
			if (!editor.isComposing() && editorState.read(() => $unlike().length)) editor.update(() => {
				const title = $row($cursorLine()!).title;
				for (const line of $unlike()) $fillLine(line, { ...$row(line), title });
			}, { tag: HISTORY_MERGE_TAG });
			// An emptied document still has a line to write on.
			if (editorState.read(() => $getRoot().isEmpty())) editor.update(() => void $getRoot().append($createLine(0)).selectEnd(), { tag: HISTORY_MERGE_TAG });
		}),
		editor.registerCommand(KEY_DOWN_COMMAND, (event) => {
			if (event.isComposing) return false;
			if (menuTakes(event)) return true;
			const plain = !event.metaKey && !event.ctrlKey;
			if (event.key === 'Tab' && plain && !event.altKey) {
				event.preventDefault();
				$indent(event.shiftKey ? -1 : 1, nest);
				return true;
			}
			if (event.altKey && plain && !event.shiftKey && (event.key === 'ArrowUp' || event.key === 'ArrowDown')) {
				event.preventDefault();
				$step(event.key === 'ArrowUp' ? -1 : 1, nest);
				return true;
			}
			// Saving with ⌘↵ is the page's.
			return event.key === 'Enter' && !plain;
		}, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(INSERT_PARAGRAPH_COMMAND, enter, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(INSERT_LINE_BREAK_COMMAND, () => {
			const line = $cursorLine();
			return (!!line && isHeading(line.getDepth()) && !!ondescribe?.(line)) || enter();
		}, COMMAND_PRIORITY_HIGH),
		...[DELETE_CHARACTER_COMMAND, DELETE_WORD_COMMAND, DELETE_LINE_COMMAND].map((command) => editor.registerCommand(command, (backward) => $cutLines() || $erase(backward, nest), COMMAND_PRIORITY_HIGH)),
		editor.registerCommand(REMOVE_TEXT_COMMAND, $cutLines, COMMAND_PRIORITY_HIGH),
		editor.registerCommand(CONTROLLED_TEXT_INSERTION_COMMAND, (input) => {
			$cutLines();
			// Typed with the cursor inside a link that is one piece: it goes beside it, never over it.
			$leaveLink(null);
			const text = typeof input === 'string' ? input : input.data;
			return !!headings && text === ' ' && $makeHeading(nest);
		}, COMMAND_PRIORITY_HIGH),
		// The browser puts a space in itself, so the mark is read once it has. Typing changes the words, not the line.
		editor.registerNodeTransform(TextNode, (words) => {
			const line = words.getParent();
			// `[[` where a title was rubbed out links something else there.
			if ($isLine(line) && $isNamed(line) && line.getTextContent().startsWith('[[')) line.setLink(null);
			if (headings && $isLine(line) && !isHeading(line.getDepth()) && !$linkOf(line) && /^#{1,6}\s/.test(line.getTextContent()) && $cursorLine()?.is(line)) $makeHeading(nest);
		}),
		editor.registerCommand(COPY_COMMAND, (event) => $copied(event), COMMAND_PRIORITY_HIGH),
		editor.registerCommand(CUT_COMMAND, (event) => {
			if (!$copied(event)) return false;
			const touched = $selected();
			const selection = $getSelection();
			if ($isRangeSelection(selection) && !$cutLines()) selection.removeText();
			const line = $cursorLine();
			if (line && !line.getTextContentSize()) line.setLink(null);
			// Whole lines cut leave no empty line behind.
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
