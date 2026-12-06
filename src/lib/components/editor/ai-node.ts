import {
	$applyNodeReplacement, $getSelection, $isElementNode, $isRangeSelection, $isTextNode, ElementNode,
	type BaseSelection, type DOMConversionMap, type LexicalNode, type NodeKey, type SerializedElementNode, type Spread
} from 'lexical';
import type { TextMatchTransformer } from '@lexical/markdown';

/**
 * Words an AI wrote, as the editor holds them: an inline wrapper round a run of text (and its
 * links), drawn as the same `<ai>` element posts show and written to Markdown as `<ai>…</ai>`.
 * Typing at either end of a run lands outside it, and typing in the middle parts the run round
 * what is typed, so anything typed is the writer's own.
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
	return selection.extract().filter($isTextNode).filter(node => node.getParent()?.getType() !== 'code' && !node.hasFormat('code'));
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

/**
 * Before something is typed or pasted in the middle of a run: parts the run at the caret and
 * sets the caret between the halves, so what arrives is the writer's words. Says whether it
 * parted one; at a run's two ends there is nothing to part, and typing lands outside anyway.
 */
export function $stepOutOfAi(): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;
	if (!selection.isCollapsed()) {
		if (!runOf(selection.anchor.getNode()) && !runOf(selection.focus.getNode())) return false;
		selection.removeText();
	}
	const node = selection.anchor.getNode();
	const ai = node.getParent();
	// Inside a link in a run, typing goes on being the link's words.
	if (!$isTextNode(node) || !$isAiNode(ai)) return false;
	const offset = selection.anchor.offset;
	let after: LexicalNode[];
	if (offset > 0 && offset < node.getTextContentSize()) {
		const [, right] = node.splitText(offset);
		after = [right, ...right.getNextSiblings()];
	} else if (offset === 0) {
		if (!node.getPreviousSibling()) return false;
		after = [node, ...node.getNextSiblings()];
	} else {
		after = node.getNextSiblings();
	}
	if (!after.length) return false;
	const rest = $createAiNode(ai.getBy());
	ai.insertAfter(rest);
	rest.append(...after);
	// A point in the paragraph itself, between the halves: in neither run.
	const parent = rest.getParentOrThrow();
	const index = rest.getIndexWithinParent();
	selection.anchor.set(parent.getKey(), index, 'element');
	selection.focus.set(parent.getKey(), index, 'element');
	return true;
}

/** Types text at the caret when the caret is in the middle of a run, parting the run round it. Otherwise does nothing and says so. */
export function $typeIntoAi(text: string): boolean {
	if (!$stepOutOfAi()) return false;
	const selection = $getSelection();
	if ($isRangeSelection(selection)) selection.insertText(text);
	return true;
}
