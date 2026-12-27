import { $applyNodeReplacement, $createTextNode, $getRoot, $getSelection, $isRangeSelection, ParagraphNode, TextNode, type EditorConfig, type LexicalEditor, type LexicalNode, type NodeKey, type RangeSelection, type SerializedParagraphNode, type SerializedTextNode, type Spread } from 'lexical';
import type { OutlineLine } from '../tag-outline';
import { deepest, isHeading, levelOf, lineWords } from './rows';

type SerializedLine = Spread<{ depth: number }, SerializedParagraphNode>;
type Link = Omit<OutlineLine, 'depth' | 'published' | 'shared'>;
type SerializedLink = Spread<{ link: Link }, SerializedTextNode>;

/** A line of the outline: what it links or says, and how deep it sits (below 0 for a series' own line). */
export class LineNode extends ParagraphNode {
	__depth: number;

	static getType() { return 'outline-line'; }
	static clone(node: LineNode) { return new LineNode(node.__depth, node.__key); }
	static importJSON(json: SerializedLine) { return $createLine(json.depth).updateFromJSON(json); }

	constructor(depth = 0, key?: NodeKey) {
		super(key);
		this.__depth = depth;
	}

	exportJSON(): SerializedLine { return { ...super.exportJSON(), depth: this.getDepth() }; }
	afterCloneFrom(from: this) { super.afterCloneFrom(from); this.__depth = from.__depth; }
	getDepth(): number { return this.getLatest().__depth; }
	setDepth(depth: number): this {
		if (depth === this.getDepth()) return this;
		const self = this.getWritable();
		self.__depth = depth;
		return self;
	}

	createDOM(_config: EditorConfig): HTMLElement {
		const element = document.createElement('p');
		this.#draw(element);
		return element;
	}
	updateDOM(before: this, element: HTMLElement): boolean {
		if (before.__depth !== this.__depth) this.#draw(element);
		return false;
	}
	#draw(element: HTMLElement) {
		element.className = isHeading(this.__depth) ? 'outliner-line outliner-heading' : 'outliner-line';
		element.style.setProperty('--depth', String(Math.max(0, this.__depth)));
	}

	insertNewAfter(_selection: RangeSelection, restoreSelection = true): LineNode {
		const line = $createLine(isHeading(this.getDepth()) ? 0 : this.getDepth());
		this.insertAfter(line, restoreSelection);
		return line;
	}
	collapseAtStart(): boolean { return true; }
}

/** What a line links: a post, a tag or a draft, by its title. It is one piece: taken out whole, never typed into. */
export class LinkNode extends TextNode {
	__link: Link;

	static getType() { return 'outline-link'; }
	static clone(node: LinkNode) { return new LinkNode(node.__link, node.__key); }
	static importJSON(json: SerializedLink) { return $createLink(json.link); }

	constructor(link: Link, key?: NodeKey) {
		super(link.title || 'Untitled', key);
		this.__link = link;
		this.__mode = 1;
	}

	exportJSON(): SerializedLink { return { ...super.exportJSON(), link: this.getLink() }; }
	afterCloneFrom(from: this) { super.afterCloneFrom(from); this.__link = from.__link; }
	getLink(): Link { return this.getLatest().__link; }
	setLink(link: Link): this {
		const self = this.getWritable();
		self.__link = link;
		return self;
	}

	createDOM(config: EditorConfig, editor?: LexicalEditor): HTMLElement {
		const element = super.createDOM(config, editor);
		this.#draw(element);
		return element;
	}
	updateDOM(before: this, element: HTMLElement, config: EditorConfig): boolean {
		const replaced = super.updateDOM(before, element, config);
		if (!replaced) this.#draw(element);
		return replaced;
	}
	#draw(element: HTMLElement) {
		const { ref, draft, related } = this.__link;
		element.className = 'outliner-link';
		element.dataset.kind = ref.startsWith('/tags/') ? 'tag' : draft ? 'draft' : 'post';
		element.toggleAttribute('data-related', !!related);
	}

	canInsertTextBefore() { return false; }
	canInsertTextAfter() { return false; }
	isTextEntity(): true { return true; }
}

export function $createLine(depth = 0): LineNode { return $applyNodeReplacement(new LineNode(depth)); }
export function $createLink(link: Link): LinkNode { return $applyNodeReplacement(new LinkNode(link)); }
export const $isLine = (node: LexicalNode | null | undefined): node is LineNode => node instanceof LineNode;
export const $isLink = (node: LexicalNode | null | undefined): node is LinkNode => node instanceof LinkNode;

/** The editor's nodes. Lexical's own paragraphs, which it makes in places, are lines too. */
export const OUTLINER_NODES = [LineNode, LinkNode, { replace: ParagraphNode, with: () => new LineNode(0), withKlass: LineNode }];

export const $lines = (): LineNode[] => $getRoot().getChildren().filter($isLine);
export const $linkOf = (line: LineNode): LinkNode | undefined => line.getChildren().find($isLink);

/** The line a node is in. */
export function $lineOf(node: LexicalNode | null): LineNode | null {
	for (let at = node; at; at = at.getParent()) if ($isLine(at)) return at;
	return null;
}

export function $fillLine(line: LineNode, row: OutlineLine): LineNode {
	line.clear();
	if (row.ref) {
		const { ref, title, href, draft, related } = row;
		line.append($createLink({ ref, title, ...(href ? { href } : {}), ...(draft ? { draft } : {}), ...(related ? { related } : {}) }));
	} else if (row.title) line.append($createTextNode(row.title));
	return line;
}
export const $rowLine = (row: OutlineLine): LineNode => $fillLine($createLine(row.depth), row);

/** A line as a row. A line with nothing on it has no title. */
export function $row(line: LineNode): OutlineLine {
	const link = $linkOf(line)?.getLink();
	return link ? { ...link, depth: line.getDepth() } : { ref: '', title: lineWords(line.getTextContent()), depth: line.getDepth() };
}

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
 * Keeps a line one thing: a link, or words. Words written beside a link move to a line of their own,
 * before or after it, and a line never sits deeper than one below the line over it.
 */
export function $settleLine(line: LineNode) {
	if (!line.isAttached()) return;
	const above = line.getPreviousSibling();
	const depth = line.getDepth();
	if (!isHeading(depth)) line.setDepth(Math.max(0, Math.min(depth, deepest($isLine(above) ? above.getDepth() : undefined))));
	const below = line.getNextSibling();
	if ($isLine(below) && below.getDepth() > line.getDepth() + 1) below.markDirty();

	const link = $linkOf(line);
	if (!link || line.getChildrenSize() === 1) return;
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
		for (const node of after) if (!$isLink(node) && node instanceof TextNode && /^\s/.test(node.getTextContent())) node.setTextContent(node.getTextContent().trimStart());
	} else if (after.length) {
		for (const node of after) node.remove();
		link.selectEnd();
	}
}

/**
 * Says on each line's element what its style needs of the lines around it: how deep its series is nested, and whether a series' line has no name, or nothing under it.
 * `about` is what is written under a series' name, with no part in the document.
 */
export function $drawSeries(editor: LexicalEditor, about?: (tag: string, bare: boolean) => string) {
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
		const name = heading ? line.getTextContent().replace(/^#/, '').trim() : '';
		const says = (name && about?.(name, bare)) || '';
		if (says) element.dataset.about = says;
		else delete element.dataset.about;
	}
}
