import {
	$applyNodeReplacement, $createRangeSelection, $getRoot, $getSelection, $isElementNode, $isParagraphNode, $isRangeSelection, $isTextNode, $setSelection, ElementNode,
	type BaseSelection, type DOMConversionMap, type LexicalNode, type NodeKey, type PointType, type RangeSelection, type SerializedElementNode, type Spread, type TextNode
} from 'lexical';
import type { TextMatchTransformer } from '@lexical/markdown';

/**
 * Words an AI wrote, as the editor holds them: an inline wrapper round a run of text (and its
 * links), drawn as the same `<ai>` element posts show and written to Markdown as `<ai>…</ai>`.
 * Typing at either end of a run lands outside it, and typing or starting a new line in the
 * middle parts the run there, so anything typed is the writer's own.
 */
export type SerializedAiNode = Spread<{ by: string }, SerializedElementNode>;

export class AiNode extends ElementNode {
	__by: string;

	static getType(): string { return 'ai'; }
	static clone(node: AiNode): AiNode { return new AiNode(node.__by, node.__key); }
	constructor(by = '', key?: NodeKey) { super(key); this.__by = by; }

	/** Which AI, when the mark says. */
	getBy(): string { return this.getLatest().__by; }

	createDOM(): HTMLElement {
		const element = document.createElement('ai');
		if (this.__by) element.setAttribute('by', this.__by);
		return element;
	}
	updateDOM(previous: AiNode, element: HTMLElement): boolean {
		if (previous.__by !== this.__by) {
			if (this.__by) element.setAttribute('by', this.__by);
			else element.removeAttribute('by');
		}
		return false;
	}
	static importDOM(): DOMConversionMap {
		return { ai: () => ({ conversion: element => ({ node: $createAiNode(element.getAttribute('by') ?? '') }), priority: 1 }) };
	}
	static importJSON(json: SerializedAiNode): AiNode { return $createAiNode(json.by).updateFromJSON(json); }
	exportJSON(): SerializedAiNode { return { ...super.exportJSON(), by: this.getBy() }; }

	isInline(): true { return true; }
	canBeEmpty(): false { return false; }
	canInsertTextBefore(): false { return false; }
	canInsertTextAfter(): false { return false; }
	/** A copy of part of a run keeps its mark. */
	extractWithChild(_child: LexicalNode, selection: BaseSelection | null): boolean {
		if (!$isRangeSelection(selection)) return false;
		return this.isParentOf(selection.anchor.getNode()) && this.isParentOf(selection.focus.getNode()) && selection.getTextContent().length > 0;
	}
}

export function $createAiNode(by = ''): AiNode { return $applyNodeReplacement(new AiNode(by)); }
export function $isAiNode(node: LexicalNode | null | undefined): node is AiNode { return node instanceof AiNode; }

const tag = (by: string) => `<ai${by && !/["<>]/.test(by) ? ` by="${by}"` : ''}>`;

/** Reads and writes `<ai>…</ai>` (or `<ai by="Claude">…</ai>`) within a line. */
export const AI: TextMatchTransformer = {
	type: 'text-match',
	dependencies: [AiNode],
	export: (node, exportChildren) => ($isAiNode(node) ? `${tag(node.getBy())}${exportChildren(node)}</ai>` : null),
	importRegExp: /<ai(?:\s+by="([^"<>]*)")?>(.+?)<\/ai>/,
	regExp: /<ai(?:\s+by="([^"<>]*)")?>(.+?)<\/ai>$/,
	trigger: '>',
	replace: (textNode, match) => {
		textNode.setTextContent(match[2]);
		const ai = $createAiNode(match[1] ?? '');
		textNode.insertBefore(ai);
		ai.append(textNode);
		// The words inside are read on for their own emphasis and links.
		return textNode;
	}
};

/** Two runs set side by side read as one: `<ai>a</ai><ai>b</ai>` is `<ai>ab</ai>`. */
export function joinAiRuns(markdown: string): string {
	return markdown.replace(/(<ai(?:\s+by="[^"<>]*")?>)((?:(?!<\/?ai[\s>]).)*)<\/ai>\1/g, '$1$2');
}

/** Code is left alone: nobody is taken to have written it by hand. */
const isWords = (node: TextNode) => node.getParent()?.getType() !== 'code' && !node.hasFormat('code');

const runOf = (node: LexicalNode): AiNode | null => {
	for (let parent = node.getParent(); parent; parent = parent.getParent()) if ($isAiNode(parent)) return parent;
	return null;
};

/** Takes one of a run's children out of it, leaving what came before and after as runs. */
function $liftOut(node: LexicalNode): void {
	const ai = runOf(node);
	if (!ai) return;
	let child = node;
	while (child.getParent() !== ai) child = child.getParent()!;
	const after = child.getNextSiblings();
	if (after.length) {
		const rest = $createAiNode(ai.getBy());
		ai.insertAfter(rest);
		rest.append(...after);
	}
	ai.insertAfter(child);
	if (ai.isEmpty()) ai.remove();
}

function $join(ai: AiNode): void {
	const next = ai.getNextSibling();
	if ($isAiNode(next) && next.getBy() === ai.getBy()) {
		ai.append(...next.getChildren());
		next.remove();
	}
}

/** The selected words, split off at the selection's ends. Code is left alone: nobody is taken to have written it by hand. */
function $selectedWords() {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || selection.isCollapsed()) return [];
	return selection.extract().filter($isTextNode).filter(isWords);
}

/** Puts words in runs of an AI's, those already in one aside. */
function $markWords(words: TextNode[], by: string): void {
	// A link selected whole goes into the run as a link, rather than getting a run inside it.
	const chosen = new Set(words.map(node => node.getKey()));
	const pieces: LexicalNode[] = [];
	for (const node of words) {
		const parent = node.getParent();
		const piece = parent && parent.isInline() && !$isAiNode(parent) && parent.getAllTextNodes().every(text => chosen.has(text.getKey())) ? parent : node;
		if (!pieces.includes(piece)) pieces.push(piece);
	}
	const made: AiNode[] = [];
	for (const node of pieces) {
		if (runOf(node) || ($isElementNode(node) && node.getChildren().some($isAiNode))) continue;
		const before = node.getPreviousSibling();
		// Carries on the run it follows, so a marked sentence is one run and not a run per piece.
		if ($isAiNode(before) && before.getBy() === by) before.append(node);
		else {
			const ai = $createAiNode(by);
			node.insertBefore(ai);
			ai.append(node);
			made.push(ai);
		}
	}
	for (const ai of made) if (ai.isAttached()) $join(ai);
}

/**
 * Says who wrote the selected words: an AI (`by` names which, or is empty for one not named), or
 * with `null` the writer, which takes the mark off.
 */
export function $setAi(by: string | null): boolean {
	const words = $selectedWords();
	if (!words.length) return false;
	for (const node of words) {
		const run = runOf(node);
		if (run && run.getBy() !== by && node.isAttached()) $liftOut(node);
	}
	if (by === null) return true;
	$markWords(words, by);
	return true;
}

/** Whose the selected words are: an AI's `by` when all of them are one AI's, `null` when all are the writer's, else undefined. */
export function $selectedAi(): string | null | undefined {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || selection.isCollapsed()) return undefined;
	// Read without parting the text at the selection's ends, so it can be asked outside an update.
	const owners = new Set(selection.getNodes().filter($isTextNode).map(node => runOf(node)?.getBy() ?? null));
	return owners.size === 1 ? [...owners][0] : undefined;
}

/** Marks the selected words as an AI's, or, when every one of them already is that AI's, as the writer's. */
export function $toggleAi(by = ''): boolean {
	const words = $selectedWords();
	if (!words.length) return false;
	return $setAi(words.every(node => runOf(node)?.getBy() === by) ? null : by);
}

/** Sets the caret between two of an element's children: in none of them. */
function $caretBetween(selection: RangeSelection, parent: ElementNode, index: number): void {
	selection.anchor.set(parent.getKey(), index, 'element');
	selection.focus.set(parent.getKey(), index, 'element');
}

/**
 * Before something is typed, pasted or broken onto a new line in a run: takes any selected words
 * out, parts the run at the caret and sets the caret between the halves, or just outside the run
 * at its two ends, so what arrives is the writer's words. In a link inside a run the link stays
 * whole and the run parts within it. Says whether the caret was in a run.
 */
export function $stepOutOfAi(): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;
	const inRun = () => {
		const node = selection.anchor.getNode();
		return $isAiNode(node) ? node : runOf(node);
	};
	if (!selection.isCollapsed()) {
		const focus = selection.focus.getNode();
		if (!inRun() && !$isAiNode(focus) && !runOf(focus)) return false;
		selection.removeText();
		// The whole run went: the caret is already in the writer's words.
		if (!inRun()) return false;
	}
	const ai = inRun();
	if (!ai) return false;

	// The caret as a place between two children of `holder`, moved out of anything it is at the edge of.
	const node = selection.anchor.getNode();
	const { offset } = selection.anchor;
	let holder: ElementNode;
	let index: number;
	if ($isTextNode(node)) {
		holder = node.getParentOrThrow();
		index = node.getIndexWithinParent();
		if (offset >= node.getTextContentSize()) index++;
		else if (offset > 0) { node.splitText(offset); index++; }
	} else if ($isElementNode(node)) {
		holder = node;
		index = offset;
	} else return false;
	while (!holder.is(ai) && (index === 0 || index === holder.getChildrenSize())) {
		index = holder.getIndexWithinParent() + (index === 0 ? 0 : 1);
		holder = holder.getParentOrThrow();
	}

	if (!holder.is(ai)) {
		// Inside a link: the run goes round each half of its words rather than round the link.
		if (!holder.getParentOrThrow().is(ai)) return false;
		$liftOut(holder);
		const words = holder.getChildren();
		for (const half of [words.slice(0, index), words.slice(index)]) {
			const part = $createAiNode(ai.getBy());
			half[0].insertBefore(part);
			part.append(...half);
		}
		$caretBetween(selection, holder, 1);
		return true;
	}
	const after = ai.getChildren().slice(index);
	if (index > 0 && after.length) {
		const rest = $createAiNode(ai.getBy());
		ai.insertAfter(rest);
		rest.append(...after);
	}
	$caretBetween(selection, ai.getParentOrThrow(), ai.getIndexWithinParent() + (index > 0 ? 1 : 0));
	return true;
}

/**
 * Types text at the caret when the caret is in a run, parting the run round it. Otherwise does
 * nothing and says so. `range` is what the browser is replacing when that isn't the selection,
 * as a word it corrects is not.
 */
export function $typeIntoAi(text: string, range?: StaticRange): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;
	const before = selection.clone();
	if (range && !range.collapsed) selection.applyDOMRange(range);
	const replacing = !selection.isCollapsed() && [selection.anchor, selection.focus].some(point => runOf(point.getNode()));
	if (!$stepOutOfAi() && !replacing) {
		// Nothing of an AI's here: left to the editor as it was.
		$setSelection(before);
		return false;
	}
	const now = $getSelection();
	if ($isRangeSelection(now)) now.insertText(text);
	return true;
}

/** How many characters of text stand before a point, counted over the whole post: a place that outlives the nodes round it. */
function $placeOf(point: PointType): number {
	const node = point.getNode();
	const child = $isElementNode(node) ? node.getChildAtIndex(point.offset) : null;
	let count = 0;
	for (const text of $getRoot().getAllTextNodes()) {
		if (text.is(node)) return count + point.offset;
		if ($isElementNode(node)) {
			if (child ? text.is(child) || child.isParentOf(text) || child.isBefore(text) : !node.isParentOf(text) && node.isBefore(text)) return count;
		}
		count += text.getTextContentSize();
	}
	return count;
}

/** The start and end of the selection as places in the post's text. */
export function $selectedPlaces(): { start: number; end: number } | null {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return null;
	const places = [$placeOf(selection.anchor), $placeOf(selection.focus)];
	return { start: Math.min(...places), end: Math.max(...places) };
}

/** Selects the words between two places, without the spaces at either end. Says whether there were any. */
export function $selectPlaces(start: number, end: number): boolean {
	const texts = $getRoot().getAllTextNodes();
	const all = texts.map(node => node.getTextContent()).join('');
	while (start < end && /\s/.test(all[start])) start++;
	while (end > start && /\s/.test(all[end - 1])) end--;
	if (start >= end) return false;
	const selection = $createRangeSelection();
	let count = 0;
	for (const node of texts) {
		const size = node.getTextContentSize();
		if (start >= count && start < count + size) selection.anchor.set(node.getKey(), start - count, 'text');
		if (end > count && end <= count + size) selection.focus.set(node.getKey(), end - count, 'text');
		count += size;
	}
	$setSelection(selection);
	return true;
}

/** Puts the caret at a place in the post's text, in the words before it. */
export function $caretAt(place: number): void {
	let count = 0;
	for (const node of $getRoot().getAllTextNodes()) {
		const size = node.getTextContentSize();
		if (place <= count + size) { node.select(place - count, place - count); return; }
		count += size;
	}
}

/**
 * Reads a mark round whole blocks (`<ai by="Claude">` and `</ai>` on lines of their own), which
 * the importer leaves as two paragraphs of text: the words between go in runs, and the two lines go.
 */
export function $readAiBlocks(): void {
	let open: { line: LexicalNode; by: string; blocks: LexicalNode[] } | null = null;
	for (const block of $getRoot().getChildren()) {
		const text = $isParagraphNode(block) ? block.getTextContent().trim() : '';
		const start = /^<ai(?:\s+by="([^"<>]*)")?>$/.exec(text);
		if (start) open = { line: block, by: start[1] ?? '', blocks: [] };
		else if (text === '</ai>' && open) {
			for (const node of open.blocks) if ($isElementNode(node)) $markWords(node.getAllTextNodes().filter(isWords), open.by);
			if (open.blocks.length) { open.line.remove(); block.remove(); }
			open = null;
		} else open?.blocks.push(block);
	}
}

/**
 * The runs that carry on the one before them, with none of the writer's words between: the later
 * paragraphs and list items of one passage, which its first run's maker's mark stands for.
 */
export function $carriedOnRuns(): Set<NodeKey> {
	const carried = new Set<NodeKey>();
	let last: AiNode | null = null;
	for (const text of $getRoot().getAllTextNodes()) {
		if (!text.getTextContent().trim() || !isWords(text)) continue;
		const run = runOf(text);
		if (run && last && !run.is(last) && run.getBy() === last.getBy()) carried.add(run.getKey());
		last = run;
	}
	return carried;
}
