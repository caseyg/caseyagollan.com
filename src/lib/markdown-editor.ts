import {
	$getSelection, $isElementNode, $isParagraphNode, $isRangeSelection, $isTextNode, $parseSerializedNode, $getRoot, $createTextNode,
	createEditor, type EditorState, type LexicalNode, type NodeKey, type RangeSelection, type SerializedLexicalNode
} from 'lexical';
import type { ElementTransformer, TextFormatTransformer, Transformer } from '@lexical/markdown';
import {
	HeadingNode, QuoteNode, ListNode, ListItemNode, LinkNode, CodeNode, HorizontalRuleNode,
	HEADING, QUOTE, CODE, UNORDERED_LIST, ORDERED_LIST, LINK, HR, TEXT_FORMAT_TRANSFORMERS,
	ITALIC_STAR, ITALIC_UNDERSCORE, BOLD_STAR, BOLD_UNDERSCORE,
	convertFromMarkdownString, convertToMarkdownString
} from 'svelte-lexical';
import type { Figure } from '$lib/markdown-figure';
import { $isFigureNode, FIGURE, IMAGE, FigureNode } from '$lib/components/editor/figure-node';
import { $isEmbedNode, EMBED, EmbedNode } from '$lib/components/editor/embed-node';
import { $readAiBlocks, AI, AiNode, joinAiRuns } from '$lib/components/editor/ai-node';
import { QuoteBlockNode, quoteBlock } from '$lib/components/editor/quote-node';
import { renderContent } from '$lib/utils/renderContent';

/** Rules are written `---`, as the posts write them, not Lexical's `***`. */
const RULE: ElementTransformer = { ...(HR as ElementTransformer), export: (node, children) => ((HR as ElementTransformer).export(node, children) === null ? null : '---') };

const count = (markdown: string, pattern: RegExp) => markdown.match(pattern)?.length ?? 0;

/**
 * The Markdown the rich editor reads and writes back, for a given post.
 * Emphasis is written with the marks the post already uses (`_` or `*`, `__`
 * or `**`), so an edit doesn't restyle the rest of it. Anything else stays literal text.
 */
export function transformersFor(markdown = ''): Transformer[] {
	const underscoreItalics = count(markdown, /(?<![\w\\_])_(?![_\s])[^_\n]*?[^\s_\\]?_(?![\w_])/g) > count(markdown, /(?<![\\*])\*(?![*\s])[^*\n]*?[^\s*\\]?\*(?!\*)/g);
	const underscoreBold = count(markdown, /(?<![\w\\_])__(?![_\s])/g) > count(markdown, /(?<![\\*])\*\*(?![*\s])/g);
	const first: TextFormatTransformer[] = [underscoreItalics ? ITALIC_UNDERSCORE : ITALIC_STAR, underscoreBold ? BOLD_UNDERSCORE : BOLD_STAR];
	const text = [...first, ...TEXT_FORMAT_TRANSFORMERS.filter(t => !first.includes(t))];
	const list: Transformer[] = [FIGURE, IMAGE, EMBED, quoteBlock(() => list), HEADING, QUOTE, CODE, UNORDERED_LIST, ORDERED_LIST, RULE, ...text, AI, LINK];
	return list;
}

/** The rules for a new post. */
export const transformers = transformersFor();
export const nodes = [HeadingNode, QuoteNode, QuoteBlockNode, ListNode, ListItemNode, LinkNode, CodeNode, HorizontalRuleNode, FigureNode, EmbedNode, AiNode];

export function importMarkdown(markdown: string, list = transformersFor(markdown)): void {
	convertFromMarkdownString(markdown.replace(/\r\n?/g, '\n'), list);
	if (/<\/ai>/.test(markdown)) $readAiBlocks();
}

/** Where the caret is, as a top-level block and a place in its words, which outlives reading the Markdown again. */
export interface TextPlace { block: number; text: string; offset: number }

export function $textPlace(): TextPlace | null {
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return null;
	const node = selection.anchor.getNode();
	const top = node.getTopLevelElement();
	if (!top) return null;
	let offset = 0;
	if ($isTextNode(node)) {
		for (const text of top.getAllTextNodes()) {
			if (text.is(node)) { offset += selection.anchor.offset; break; }
			offset += text.getTextContentSize();
		}
	}
	return { block: top.getIndexWithinParent(), text: top.getTextContent(), offset };
}

/** Puts the caret back at a place: in the block whose words match nearest where it was, else the block that is there now. */
export function $restorePlace(place: TextPlace): void {
	const blocks = $getRoot().getChildren();
	if (!blocks.length) return;
	// The block with the same words, else one whose words up to the caret are the same, nearest where it was.
	const nearest = (fits: (text: string) => boolean) => blocks.reduce((found, block, index) =>
		fits(block.getTextContent()) && (found < 0 || Math.abs(index - place.block) < Math.abs(found - place.block)) ? index : found, -1);
	const before = place.text.slice(0, place.offset);
	let found = nearest(text => text === place.text);
	if (found < 0 && before.trim()) found = nearest(text => text.startsWith(before));
	const top = blocks[found >= 0 ? found : Math.min(place.block, blocks.length - 1)];
	if (!$isElementNode(top)) { top.selectNext(0, 0); return; }
	let left = place.offset;
	for (const text of top.getAllTextNodes()) {
		const size = text.getTextContentSize();
		if (left <= size) { text.select(left, left); return; }
		left -= size;
	}
	top.selectEnd();
}

/** Markdown read into blocks, away from the editor that will show them. */
function readBlocks(markdown: string, list: Transformer[], tidy?: () => void): SerializedLexicalNode[] {
	const editor = createEditor({ nodes, onError: error => { throw error; } });
	editor.update(() => { importMarkdown(markdown, list); tidy?.(); }, { discrete: true });
	return editor.getEditorState().toJSON().root.children;
}

type Written = SerializedLexicalNode & { children?: Written[]; source?: string; figure?: Figure; text?: string };
const $written = (node: LexicalNode): Written => ({ ...node.exportJSON(), ...($isElementNode(node) ? { children: node.getChildren().map($written) } : {}) });
/** Set by the editor as it draws or types, and no part of what a block says. */
const PASSING = new Set(['direction', 'textFormat', 'textStyle', 'version']);
const wordsOf = (block: Written): string => block.text ?? (block.children ?? []).map(wordsOf).join('');
/** What a block says, the same for two blocks that would be drawn the same. */
const saysOf = (block: Written, markdown?: string) => markdown ?? JSON.stringify(block, (key, value) => (PASSING.has(key) ? undefined : value));

/** The longest run of pairs, in order, of things the two lists share. */
function pairs(before: string[], after: string[]): [number, number][] {
	let start = 0;
	while (start < before.length && start < after.length && before[start] === after[start]) start++;
	let end = 0;
	while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
	const a = before.slice(start, before.length - end), b = after.slice(start, after.length - end);
	const longest = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
	for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) longest[i][j] = a[i] === b[j] ? longest[i + 1][j + 1] + 1 : Math.max(longest[i + 1][j], longest[i][j + 1]);
	const found: [number, number][] = Array.from({ length: start }, (_, index) => [index, index]);
	for (let i = 0, j = 0; i < a.length && j < b.length;) {
		if (a[i] === b[j]) found.push([start + i++, start + j++]);
		else if (longest[i + 1][j] >= longest[i][j + 1]) i++;
		else j++;
	}
	for (let index = end; index > 0; index--) found.push([before.length - index, after.length - index]);
	return found;
}

/**
 * Shows Markdown that changed elsewhere (another device writing the same draft) in place of the
 * editor's. Only the blocks that differ are changed: the rest stay the very ones on the page, so
 * their pictures aren't loaded again and nothing around them moves. The caret stays in the words
 * it was in. Answers the blocks that are new. Run inside `editor.update`.
 */
export function $replaceMarkdown(markdown: string, list: Transformer[], keepCaret: boolean): NodeKey[] {
	const root = $getRoot(), old = root.getChildren(), place = keepCaret ? $textPlace() : null;
	const fresh = readBlocks(markdown, list) as Written[];
	// A picture on its way up is written as a line of its own, which reads back as words.
	const uploads = new Set(old.flatMap(node => ($isFigureNode(node) && node.isPending() ? [node.toMarkdown()] : [])));
	// Which of the old blocks each new one is.
	const matched = new Map(pairs(
		old.map(node => saysOf($written(node), $isFigureNode(node) || $isEmbedNode(node) ? node.toMarkdown() : undefined)),
		fresh.map(block => saysOf(block, block.source ?? (uploads.has(wordsOf(block)) ? wordsOf(block) : undefined)))
	).map(([before, after]) => [after, before]));
	const same = matched.size;
	// Between those, a picture that is still there but captioned or placed differently is changed where it is.
	for (let j = 0, i = 0; j < fresh.length; j++) {
		if (matched.has(j)) { i = matched.get(j)! + 1; continue; }
		const { figure } = fresh[j];
		if (!figure) continue;
		const next = [...matched].filter(([at]) => at > j).reduce((least, [, at]) => Math.min(least, at), old.length);
		const at = old.findIndex((node, index) => index >= i && index < next && $isFigureNode(node) && !node.isPending() && node.getFigure().src === figure.src);
		if (at < 0) continue;
		($parseSerializedNode(fresh[j]) as FigureNode).copyTo(old[at] as FigureNode);
		matched.set(j, at);
		i = at + 1;
	}
	const kept = new Set([...matched.values()].map(index => old[index].getKey()));
	const added: NodeKey[] = [];
	let last: LexicalNode | null = null;
	for (const [index, block] of fresh.entries()) {
		let node: LexicalNode;
		if (matched.has(index)) node = old[matched.get(index)!];
		else {
			node = $parseSerializedNode(block);
			if (last) last.insertAfter(node, false);
			else root.splice(0, 0, [node]);
			added.push(node.getKey());
		}
		last = node;
	}
	const caretIn = place && old[place.block]?.getKey();
	for (const node of old) {
		if (kept.has(node.getKey())) continue;
		// A line just begun, with nothing in it yet, is written nowhere: it stays for what comes.
		if (same && $isParagraphNode(node) && node.isEmpty()) { kept.add(node.getKey()); continue; }
		node.remove(true);
	}
	if (place && !(caretIn && kept.has(caretIn))) $restorePlace(place);
	return added;
}

const escape = (value: string) => value.replace(/[*_~]/g, '\\$&');
const url = String.raw`\(([^()\s]+(?: "[^"]*")?)\)`;

/**
 * Lexical closes emphasis before a link and opens it again inside and after,
 * writing `*The&#32;*[*link*](url)*, more*`. Writes it as one run instead:
 * `*The [link](url), more*`.
 */
export function joinEmphasisAroundLinks(markdown: string): string {
	let out = markdown;
	for (const mark of ['**', '__', '*', '_', '~~']) {
		const m = escape(mark);
		const not = `(?<![${escape(mark[0])}\\\\])`;
		const after = `(?!${escape(mark[0])})`;
		const open = `${not}${m}${after}`;
		// Inside a run: close, link, open.
		out = out.replace(new RegExp(`${not}((?:&#32;)?)${m}\\[${m}${after}(.+?)${not}${m}\\]${url}${m}${after}((?:&#32;)?)`, 'g'),
			(_, before, text, href, behind) => `${before ? ' ' : ''}[${text}](${href})${behind ? ' ' : ''}`);
		// Starting a run: link, then the run.
		out = out.replace(new RegExp(`(^|[\\s(])\\[${open}(.+?)${not}${m}\\]${url}${open}((?:&#32;)?)`, 'gm'),
			(_, lead, text, href, behind) => `${lead}${mark}[${text}](${href})${behind ? ' ' : ''}`);
		// Ending a run: the run, then the link.
		out = out.replace(new RegExp(`${not}((?:&#32;)?)${m}\\[${open}(.+?)${not}${m}\\]${url}(?![*_~\\w])`, 'g'),
			(_, before, text, href) => `${before ? ' ' : ''}[${text}](${href})${mark}`);
	}
	return out;
}

export function exportMarkdown(state: EditorState, list = transformers): string {
	const markdown = state.read(() => convertToMarkdownString(list));
	// Lexical escapes underscores everywhere, which breaks bare URLs when the post is rendered.
	return joinAiBlocks(joinAiRuns(joinEmphasisAroundLinks(markdown)).replace(/https?:\/\/\S+/g, href => href.replace(/\\([_*~])/g, '$1')));
}

/** Markdown's blocks, parted by blank lines. A code fence is one block, blank lines and all. */
function blocksOf(markdown: string): string[] {
	const blocks: string[] = [];
	let lines: string[] = [];
	let fence = '';
	for (const line of markdown.replace(/\r\n?/g, '\n').split('\n')) {
		const mark = /^ {0,3}(`{3,}|~{3,})/.exec(line)?.[1];
		if (fence) {
			if (mark?.startsWith(fence) && !line.trim().slice(mark.length)) fence = '';
			lines.push(line);
		} else if (mark) {
			fence = mark;
			lines.push(line);
		} else if (line.trim()) lines.push(line);
		else if (lines.length) { blocks.push(lines.join('\n')); lines = []; }
	}
	if (lines.length) blocks.push(lines.join('\n'));
	return blocks;
}

const AI_RUN = /(<ai(?:\s+by="[^"<>]*")?>)([\s\S]*?)<\/ai>/g;
/** What Markdown writes before a line's words: a list's mark, a heading's, a quote's. */
const LINE_MARKS = /^\s*(?:(?:[-*+]|\d+[.)]|#{1,6}|>)\s*)*$/;

/**
 * Writes a passage of one AI's, over several paragraphs or list items, under one mark round all of
 * them rather than one in each: `<ai by="Claude">`, the blocks, `</ai>`, blank lines between. Code
 * and rules within it, which are nobody's words, don't break it. A single line keeps its mark in it.
 */
export function joinAiBlocks(markdown: string): string {
	if ((markdown.match(/<ai[\s>]/g)?.length ?? 0) < 2) return markdown;
	const out: string[] = [];
	let passage: { mark: string; runs: number; blocks: { marked: string; bare: string; wordless: boolean }[] } | null = null;
	const close = () => {
		if (!passage) return;
		const { mark, blocks } = passage;
		const after: typeof blocks = [];
		while (blocks[blocks.length - 1].wordless) after.unshift(blocks.pop()!);
		if (passage.runs > 1) out.push(mark, ...blocks.map(block => block.bare), '</ai>');
		else out.push(...blocks.map(block => block.marked));
		out.push(...after.map(block => block.marked));
		passage = null;
	};
	for (const block of blocksOf(markdown)) {
		const wordless = /^ {0,3}(?:`{3,}|~{3,})/.test(block) || /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/.test(block);
		if (wordless) {
			if (passage) passage.blocks.push({ marked: block, bare: block, wordless });
			else out.push(block);
			continue;
		}
		const marks: string[] = [];
		const rest = block.replace(AI_RUN, (_, mark: string) => { marks.push(mark); return ''; });
		const whole = marks.length > 0 && marks.every(mark => mark === marks[0]) && rest.split('\n').every(line => LINE_MARKS.test(line));
		if (!whole || (passage && passage.mark !== marks[0])) close();
		if (!whole) { out.push(block); continue; }
		passage ??= { mark: marks[0], runs: 0, blocks: [] };
		passage.runs += marks.length;
		passage.blocks.push({ marked: block, bare: block.replace(AI_RUN, '$2'), wordless });
	}
	close();
	return out.join('\n\n');
}

function exported(markdown: string, list: Transformer[]): string {
	const editor = createEditor({ nodes, onError: error => { throw error; } });
	editor.update(() => importMarkdown(markdown, list), { discrete: true });
	return exportMarkdown(editor.getEditorState(), list);
}

/**
 * The editor writes one spelling of Markdown: `_accompanied_` where a post
 * says `*accompanied*`, no spaces at the ends of lines. Given a post as it was
 * stored, returns what puts the editor's Markdown back in the post's own
 * spelling: every block that hasn't been edited is written as it was, and a
 * post with no edits comes back byte for byte. A block is only kept this way
 * when the editor's spelling of it renders the same (spaces at the ends of
 * lines aside, which the editor never keeps), so anything the editor
 * can't hold still shows as rewritten.
 */
export function keepSpelling(original: string, list: Transformer[] = transformersFor(original)): (markdown: string) => string {
	const stored = blocksOf(original);
	// The editor's spelling of each block, with the block as the post wrote it.
	const kept = new Map<string, string[]>();
	for (const block of stored) {
		let written: string;
		try { written = exported(block, list); } catch { continue; }
		if (written !== block && renderContent(written, 'markdown') !== renderContent(block.replace(/[ \t]+$/gm, ''), 'markdown')) continue;
		kept.set(written, [...(kept.get(written) ?? []), block]);
	}
	return markdown => {
		const seen = new Map<string, number>();
		const blocks = blocksOf(markdown).map(block => {
			const spellings = kept.get(block);
			if (!spellings) return block;
			// The same words spelled two ways are given back in the order the post has them.
			const turn = seen.get(block) ?? 0;
			seen.set(block, turn + 1);
			return spellings[Math.min(turn, spellings.length - 1)];
		});
		return blocks.length === stored.length && blocks.every((block, index) => block === stored[index]) ? original : blocks.join('\n\n');
	};
}

/**
 * Whether Markdown survives a trip through the rich editor unchanged, ignoring
 * trailing whitespace. Posts that would not are safer to edit as source.
 */
export function roundTrips(markdown: string): boolean {
	const tidy = (value: string) => value.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').trim();
	try {
		const list = transformersFor(markdown);
		// Marks on each paragraph of a passage are written back as one round it, which says the same.
		return tidy(joinAiBlocks(keepSpelling(markdown, list)(exported(markdown, list)))) === tidy(joinAiBlocks(markdown));
	} catch { return false; }
}

const BLOCK_MARKS = /^ {0,3}(?:#{1,6}[ \t]+\S|[-*+][ \t]+\S|\d{1,9}[.)][ \t]+\S|>[ \t]?\S|(?:```|~~~)|(?:-{3,}|\*{3,}|_{3,})[ \t]*$)/m;
const INLINE_MARKS = /!?\[[^\]\n]+\]\([^)\s]+(?: "[^"]*")?\)|(?<![\w*])\*\*?(?![\s*])[^*\n]+(?<![\s*])\*\*?(?![\w*])|(?<![\w_])__?(?![\s_])[^_\n]+(?<![\s_])__?(?![\w_])|~~(?!\s)[^~\n]+(?<!\s)~~|(?<!`)`[^`\n]+`(?!`)/;

/** Whether plain text is written in Markdown: a heading, list, quote, rule or code fence, or emphasis, code or a link. */
export function looksLikeMarkdown(text: string): boolean {
	return BLOCK_MARKS.test(text) || INLINE_MARKS.test(text);
}

/** Whether copied HTML carries formatting of its own, beyond the paragraphs and spans every app wraps plain text in. */
export function hasFormatting(html: string): boolean {
	// Google Docs wraps everything it copies in a <b> that isn't bold.
	return /<(?:ul|ol|li|h[1-6]|blockquote|pre|code|strong|b|em|i|a|del|s|strike|table|img|hr)(?:\s[^>]*)?>/i.test(html.replace(/<b\s[^>]*font-weight:\s*normal[^>]*>/gi, ''));
}

/** Markdown as the editor's blocks. Blank lines between list items don't split the list. */
export function markdownBlocks(markdown: string, list: Transformer[] = transformersFor(markdown)): SerializedLexicalNode[] {
	return readBlocks(markdown.trim(), list, () => {
		for (const node of $getRoot().getChildren()) {
			const before = node.getPreviousSibling();
			if (node instanceof ListNode && before instanceof ListNode && before.getListType() === node.getListType()) {
				before.append(...node.getChildren());
				node.remove();
			}
		}
	});
}

/**
 * Sets Markdown down at the selection as formatted text. One paragraph joins
 * the line it is pasted into; a heading, list, quote or code block starts on its own line.
 */
export function $insertMarkdown(markdown: string, list?: Transformer[]): boolean {
	const selection = $getSelection();
	if (!$isRangeSelection(selection) || !markdown.trim()) return false;
	const blocks: LexicalNode[] = markdownBlocks(markdown, list).map($parseSerializedNode);
	if (!blocks.length) return false;
	const first = blocks[0];
	if (blocks.length === 1 && $isParagraphNode(first)) {
		// The importer trims each line; a pasted phrase keeps the spaces around it.
		const [lead] = markdown.match(/^[ \t]*/) ?? [''];
		const [trail] = markdown.match(/[ \t]*$/) ?? [''];
		selection.insertNodes([...(lead ? [$createTextNode(lead)] : []), ...first.getChildren(), ...(trail ? [$createTextNode(trail)] : [])]);
		return true;
	}
	if (!selection.isCollapsed()) selection.removeText();
	const at = () => ($getSelection() as RangeSelection).anchor.getNode().getTopLevelElement();
	if (!$isParagraphNode(first) && at()?.getTextContentSize()) selection.insertParagraph();
	const after = at()?.getNextSibling()?.getKey();
	($getSelection() as RangeSelection).insertNodes(blocks);
	// Lexical leaves an empty paragraph behind blocks set down at the end of a line.
	const last = blocks[blocks.length - 1].getLatest();
	const left = last.isAttached() ? last.getNextSibling() : null;
	if ($isParagraphNode(left) && left.isEmpty() && left.getKey() !== after) {
		left.remove();
		last.selectEnd();
	}
	return true;
}

/**
 * A paste of Markdown source, read as Markdown. Leaves alone anything copied
 * with formatting of its own (another editor, a web page) and pastes into code.
 */
export function $pasteMarkdown(data: DataTransfer | null | undefined, list?: Transformer[]): boolean {
	if (!data || data.getData('application/x-lexical-editor')) return false;
	const text = data.getData('text/plain');
	if (!text || !looksLikeMarkdown(text) || hasFormatting(data.getData('text/html'))) return false;
	const selection = $getSelection();
	if (!$isRangeSelection(selection)) return false;
	for (let node: LexicalNode | null = selection.anchor.getNode(); node; node = node.getParent()) if (node instanceof CodeNode) return false;
	return $insertMarkdown(text, list);
}
