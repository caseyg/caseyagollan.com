import { $applyNodeReplacement, $createTextNode, $getRoot, $getSelection, $isRangeSelection, $isTextNode, ParagraphNode, type EditorConfig, type LexicalEditor, type LexicalNode, type NodeKey, type RangeSelection, type SerializedParagraphNode, type Spread, type TextNode } from 'lexical';
import type { OutlineLine } from '../tag-outline';
import { deepest, isHeading, levelOf, lineWords, tagOf } from './rows';

/** What a line links, but for its title, which is the line's text. */
type Link = Pick<OutlineLine, 'ref' | 'href' | 'draft' | 'related' | 'named'>;
type SerializedLine = Spread<{ depth: number; link: Link | null }, SerializedParagraphNode>;

/**
 * A line of the outline: what it links, or words alone, and how deep it sits (below 0 for a series'
 * own line). The title of a post or draft that has one of its own (`named`) is text like any other,
 * and writing in it renames that; anything else linked is one piece (a token), taken out whole.
 */
export class LineNode extends ParagraphNode {
	__depth: number;
	__link: Link | null;

	static getType() { return 'outline-line'; }
	static clone(node: LineNode) { return new LineNode(node.__depth, node.__link, node.__key); }
	static importJSON(json: SerializedLine) { return $createLine(json.depth).setLink(json.link).updateFromJSON(json); }

	constructor(depth = 0, link: Link | null = null, key?: NodeKey) {
		super(key);
		this.__depth = depth;
		this.__link = link;
	}

	exportJSON(): SerializedLine { return { ...super.exportJSON(), depth: this.getDepth(), link: this.getLink() }; }
	afterCloneFrom(from: this) { super.afterCloneFrom(from); this.__depth = from.__depth; this.__link = from.__link; }
	getDepth(): number { return this.getLatest().__depth; }
	setDepth(depth: number): this {
		if (depth === this.getDepth()) return this;
		const self = this.getWritable();
		self.__depth = depth;
		return self;
	}

	getLink(): Link | null { return this.getLatest().__link; }
	setLink(link: Link | null): this {
		if (link === this.getLink()) return this;
		const self = this.getWritable();
		self.__link = link;
		return self;
	}

	createDOM(_config: EditorConfig): HTMLElement {
		const element = document.createElement('p');
		this.#draw(element);
		return element;
	}
	updateDOM(before: this, element: HTMLElement): boolean {
		if (before.__depth !== this.__depth || before.__link !== this.__link || !before.__size !== !this.__size) this.#draw(element);
		return false;
	}
	#draw(element: HTMLElement) {
		element.className = isHeading(this.__depth) ? 'outliner-line outliner-heading' : 'outliner-line';
		element.style.setProperty('--depth', String(Math.max(0, this.__depth)));
		const link = this.__link;
		if (link) element.dataset.kind = link.ref.startsWith('/tags/') ? 'tag' : link.draft ? 'draft' : 'post';
		else delete element.dataset.kind;
		element.toggleAttribute('data-related', !!link?.related);
		// Emptied, it says the title it still has.
		if (link?.named !== undefined && !this.__size) element.dataset.named = link.named;
		else delete element.dataset.named;
	}

	insertNewAfter(_selection: RangeSelection, restoreSelection = true): LineNode {
		const line = $createLine(isHeading(this.getDepth()) ? 0 : this.getDepth());
		this.insertAfter(line, restoreSelection);
		return line;
	}
	collapseAtStart(): boolean { return true; }
}

export function $createLine(depth = 0): LineNode { return $applyNodeReplacement(new LineNode(depth)); }
export const $isLine = (node: LexicalNode | null | undefined): node is LineNode => node instanceof LineNode;

/** The editor's nodes. Lexical's own paragraphs, which it makes in places, are lines too. */
export const OUTLINER_NODES = [LineNode, { replace: ParagraphNode, with: () => new LineNode(0), withKlass: LineNode }];

export const $lines = (): LineNode[] => $getRoot().getChildren().filter($isLine);
export const $linkOf = (line: LineNode): Link | null => line.getLink();
/** Whether a line links something whose title is written in it. */
export const $isNamed = (line: LineNode): boolean => line.getLink()?.named !== undefined;
/** A link's text that is one piece. */
export const $isPiece = (node: LexicalNode | null | undefined): node is TextNode => $isTextNode(node) && node.isToken();

/** The line a node is in. */
export function $lineOf(node: LexicalNode | null): LineNode | null {
	for (let at = node; at; at = at.getParent()) if ($isLine(at)) return at;
	return null;
}

export function $fillLine(line: LineNode, row: OutlineLine): LineNode {
	line.clear();
	if (row.ref) {
		const { ref, title, href, draft, related, named } = row;
		const text = $createTextNode(title || 'Untitled');
		line.append(named === undefined ? text.setMode('token') : text);
		return line.setLink({ ref, ...(href ? { href } : {}), ...(draft ? { draft } : {}), ...(related ? { related } : {}), ...(named !== undefined ? { named } : {}) });
	}
	if (row.title) line.append($createTextNode(row.title));
	return line.setLink(null);
}
export const $rowLine = (row: OutlineLine): LineNode => $fillLine($createLine(row.depth), row);

/** A line as a row. A line with nothing on it has no title; a title rubbed out is still the one there was. */
export function $row(line: LineNode): OutlineLine {
	const link = $linkOf(line);
	return link ? { ...link, title: line.getTextContent().replace(/\s+/g, ' ').trim() || link.named || '', depth: line.getDepth() } : { ref: '', title: lineWords(line.getTextContent()), depth: line.getDepth() };
}

/** The tag a line links, or names in words. */
export const $tagOf = (line: LineNode): string => tagOf($row(line));

/** The first and last lines the selection touches; a selection that ends at the start of a line leaves that line out. */
export function $selected(selection = $getSelection()): { lines: LineNode[]; first: number; last: number } | null {
	if (!$isRangeSelection(selection)) return null;
	const lines = $lines();
	const [start, end] = selection.isBackward() ? [selection.focus, selection.anchor] : [selection.anchor, selection.focus];
	const place = (node: LexicalNode, offset: number) => (node.is($getRoot()) ? Math.min(offset, lines.length - 1) : lines.findIndex((line) => line.is($lineOf(node))));
	const first = place(start.getNode(), start.offset);
	let last = place(end.getNode(), end.offset);
	if (first < 0 || last < 0) return null;
	if (last > first && end.offset === 0 && lines[last].getTextContentSize() > 0) last--;
	return { lines, first, last };
}

/**
 * Keeps a line one thing: a link, or words. Words written beside a link that is one piece move to a line of their own,
 * before or after it, and a line never sits deeper than one below the line over it.
 */
export function $settleLine(line: LineNode) {
	if (!line.isAttached()) return;
	const above = line.getPreviousSibling();
	const depth = line.getDepth();
	if (!isHeading(depth)) line.setDepth(Math.max(0, Math.min(depth, deepest($isLine(above) ? above.getDepth() : undefined))));
	const below = line.getNextSibling();
	if ($isLine(below) && below.getDepth() > line.getDepth() + 1) below.markDirty();

	if (!$linkOf(line) || $isNamed(line)) return;
	const link = line.getChildren().find($isPiece);
	if (!link) {
		line.setLink(null);
		return;
	}
	if (line.getChildrenSize() === 1) return;
	const own = line.getDepth();
	const before = link.getPreviousSiblings();
	const after = link.getNextSiblings();
	const said = (nodes: LexicalNode[]) => nodes.some((node) => node.getTextContent().trim());
	if (said(before)) {
		const next = $createLine(own);
		next.append(...before);
		line.insertBefore(next);
	} else for (const node of before) node.remove();
	if (said(after)) {
		const next = $createLine(isHeading(own) ? 0 : own);
		next.append(...after);
		line.insertAfter(next);
		for (const node of after) if ($isTextNode(node) && /^\s/.test(node.getTextContent())) node.setTextContent(node.getTextContent().trimStart());
	} else if (after.length) {
		for (const node of after) node.remove();
		link.selectEnd();
	}
}

/** What is drawn under a series' name: what its tag says, and where that sits. */
export interface About {
	says?: string;
	sits?: string;
}

/**
 * Says on each line's element what its style needs of the lines around it: how deep its series is nested, and whether a series' line has no name, or nothing under it.
 * `about` is what is drawn under a series' name, with no part in the document.
 */
export function $drawSeries(editor: LexicalEditor, about?: (tag: string, bare: boolean) => About) {
	let level = 0;
	for (const line of $lines()) {
		const heading = isHeading(line.getDepth());
		if (heading) level = levelOf(line.getDepth());
		const element = editor.getElementByKey(line.getKey());
		if (!element) continue;
		const below = line.getNextSibling();
		element.style.setProperty('--level', String(level));
		element.classList.toggle('unnamed', heading && !line.getTextContentSize());
		const bare = heading && !($isLine(below) && !isHeading(below.getDepth()));
		element.classList.toggle('bare', bare);
		const name = heading ? $tagOf(line) : '';
		const { says = '', sits = '' } = (name && about?.(name, bare)) || {};
		if (says || sits) element.dataset.about = [says, sits].filter(Boolean).join('\n');
		else delete element.dataset.about;
		if (sits) element.dataset.sits = sits;
		else delete element.dataset.sits;
	}
}
