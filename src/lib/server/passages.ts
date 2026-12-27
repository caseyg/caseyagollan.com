import { fromHtml } from 'hast-util-from-html';
import type { Element, Root } from 'hast';
import { getPostPermalink, type Post } from '../posts-types';
import { authored } from '../post-stats';
import { flattenSocialSnapshots } from '../social-snapshots';
import { sanitizePublishingHtml } from '../utils/sanitizeHtml';
import { renderContent } from '../utils/renderContent';
import { ATPROTO_HANDLE } from '../atproto';
import { fediverseHandle } from '../identity';
import { PASSAGE_KINDS, passageEnds, type Passage, type PassageGroup, type PassageKind } from '../passages';

/** Longer passages end in an ellipsis; the whole of one is in its post. */
const LONGEST = 600;

/** A paragraph's words. `ai` names, character by character, the model whose mark they are in. */
interface Block {
	text: string;
	ai: (string | undefined)[];
	/** Which blockquote the paragraph is in, counting from 1; 0 outside one. */
	quote: number;
	/** Where something was left out (code, a bare address), so words either side of it don't stand together on the page. */
	gaps?: number[];
	/** Every paragraph on the post's page, this one included. */
	page?: Block[];
	/** `text` as `plain` has it, once asked for. */
	plain?: string;
}

const SKIPPED = new Set(['code', 'pre', 'kbd', 'samp', 'script', 'style', 'iframe', 'svg', 'video', 'audio', 'button', 'template']);
const INLINE = new Set(['a', 'abbr', 'ai', 'b', 'bdi', 'cite', 'data', 'del', 'dfn', 'em', 'i', 'ins', 'mark', 'q', 's', 'small', 'span', 'strong', 'sub', 'sup', 'time', 'u', 'wbr']);
/** A link whose words are only its address, whole or shortened by its network, says nothing. */
const ADDRESS = /^(?:https?:\/\/)?[\w-]+(?:\.[\w-]+)+(?:[/?#…]\S*)?$/;

function plainText(node: Root | Element): string {
	return node.children.map((child) => (child.type === 'text' ? child.value : child.type === 'element' ? plainText(child) : '')).join('');
}

/** The paragraphs of rendered HTML as plain text, without code, embeds and bare addresses. */
export function textBlocks(html: string): Block[] {
	const blocks: Block[] = [];
	let open: Block | undefined;
	let quotes = 0;
	const close = () => { open = undefined; };
	const write = (text: string, quote: number, ai: string | undefined) => {
		if (!open) blocks.push((open = { text: '', ai: [], quote }));
		open.text += text;
		for (let i = 0; i < text.length; i++) open.ai.push(ai);
	};
	const gap = () => { if (open) (open.gaps ??= []).push(open.text.length); };
	const walk = (node: Root | Element, quote: number, ai: string | undefined) => {
		for (const child of node.children) {
			if (child.type === 'text') {
				if (open || child.value.trim()) write(child.value.replace(/\s+/g, ' '), quote, ai);
			} else if (child.type === 'element') {
				const name = child.tagName;
				if (SKIPPED.has(name)) { if (open) { write(' ', quote, ai); gap(); } continue; }
				if (name === 'br') { if (open) write('\n', quote, ai); continue; }
				if (name === 'a' && ADDRESS.test(plainText(child).trim())) { gap(); continue; }
				if (name === 'ai') { walk(child, quote, String(child.properties.by ?? '')); continue; }
				if (INLINE.has(name)) { walk(child, quote, ai); continue; }
				close();
				walk(child, name === 'blockquote' && !quote ? ++quotes : quote, ai);
				close();
			}
		}
	};
	walk(fromHtml(html, { fragment: true }), 0, undefined);
	return blocks.filter((block) => block.text.trim());
}

/** The model that wrote all of `text` from `start` on, if one did. */
function writer(block: Block, start: number, end: number): string | undefined {
	let by: string | undefined;
	for (let i = start; i < end; i++) {
		if (!block.text[i].trim()) continue;
		if (block.ai[i] === undefined) return undefined;
		by ??= block.ai[i];
	}
	return by;
}

const tidy = (text: string) => text.replace(/ *\n */g, '\n').replace(/[^\S\n]+/g, ' ').trim();

function shorten(text: string): string {
	if (text.length <= LONGEST) return text;
	const cut = text.slice(0, LONGEST);
	return `${cut.slice(0, Math.max(cut.search(/\s\S*$/), LONGEST / 2)).trimEnd()}…`;
}

const plain = (text: string) => text.replace(/\s+/g, ' ').toLowerCase();
/** Words of context to try before giving up on telling a passage from its like. */
const CONTEXT = 6;

/** The fewest words before a passage, or else after it, that its page has beside it and nowhere beside the same words. */
function context(block: Block, start: number, end: number, text: string): Pick<Passage, 'before' | 'after'> {
	const ends = passageEnds(text);
	const words = plain(ends.start);
	const others = (block.page ?? []).filter((other) => other !== block).map((other) => (other.plain ??= plain(other.text)));
	others.push(plain(block.text.slice(0, start)), plain(block.text.slice(start + 1)));
	const elsewhere = (sought: string) => others.some((other) => other.includes(sought));
	if (!words || !elsewhere(words)) return {};
	const from = Math.max(0, ...(block.gaps ?? []).filter((at) => at <= start));
	const to = Math.min(block.text.length, ...(block.gaps ?? []).filter((at) => at >= end));
	// Words with the space and marks between them kept as they are.
	const lead = block.text.slice(from, start).split(/(?<=\s)(?=\S)/).slice(-CONTEXT);
	const trail = block.text.slice(end, to).split(/(?<=\S)(?=\s)/).slice(0, CONTEXT);
	for (let n = 1; n <= CONTEXT; n++) {
		const before = lead.slice(-n).join('');
		if (n > lead.length || !before.trim()) break;
		if (!elsewhere(plain(before) + words)) return { before: tidy(before).replace(/\n/g, ' ') };
	}
	// A long passage is followed by its last words, not its first.
	if (ends.end || text.endsWith('…')) return {};
	for (let n = 1; n <= CONTEXT; n++) {
		const after = trail.slice(0, n).join('');
		if (n > trail.length || !after.trim()) break;
		if (!elsewhere(words + plain(after))) return { after: tidy(after).replace(/\n/g, ' ') };
	}
	return {};
}

function lift(block: Block, start: number, end: number): Passage {
	const ai = writer(block, start, end);
	const text = shorten(tidy(block.text.slice(start, end)));
	return { text, ...(ai === undefined ? {} : { ai }), ...context(block, start, end, text) };
}

/** Paragraphs lifted one after another as one passage. */
function joined(parts: Passage[]): Passage {
	if (parts.length === 1) return parts[0];
	const { ai, before } = parts[0];
	return { text: shorten(parts.map((part) => part.text).join('\n\n')), ...(parts.some((part) => part.ai === undefined) ? {} : { ai }), ...(before ? { before } : {}) };
}

const LETTER = /\p{L}/u;
const MARKS = '["“”„‟]';
/** One mark or several, then words, then the same count or more; never over a blank line. A mark after a digit is inches. */
const QUOTED = new RegExp(`(?<![\\p{L}\\p{N}])(${MARKS}+)(?=[^\\s"“”])((?:(?!\\n\\s*\\n)[^"“”„‟])+?)(?<=\\S)(${MARKS}+)(?![\\p{L}\\p{N}])`, 'gu');

function quotes(blocks: Block[]): Passage[] {
	const found: Passage[] = [];
	const quoted = new Map<number, Block[]>();
	for (const block of blocks) {
		if (block.quote) {
			const passage = quoted.get(block.quote);
			if (passage) passage.push(block);
			else quoted.set(block.quote, [block]);
		}
	}
	const done = new Set<number>();
	for (const block of blocks) {
		if (block.quote) {
			// Quotation marks inside a blockquote come with the blockquote.
			if (done.has(block.quote)) continue;
			done.add(block.quote);
			found.push({ ...joined(quoted.get(block.quote)!.map((part) => lift(part, 0, part.text.length))), block: true });
			continue;
		}
		for (const match of block.text.matchAll(QUOTED)) {
			if (LETTER.test(match[2])) found.push(lift(block, match.index, match.index + match[0].length));
		}
	}
	return found;
}

function scarequotes(blocks: Block[]): Passage[] {
	return blocks.flatMap((block) => [...block.text.matchAll(QUOTED)]
		.filter((match) => match[1].length > 1 && match[3].length > 1)
		.map((match) => lift(block, match.index, match.index + match[0].length)));
}

const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
const OPENERS: Record<string, string> = { ')': '(', ']': '[', '”': '“', '"': '"' };

/** Where the bracket or quotation closed at `at` was opened, if it was. */
function opening(text: string, at: number): number | undefined {
	const close = text[at];
	const open = OPENERS[close];
	if (!open) return undefined;
	let depth = 0;
	for (let i = at; i >= 0; i--) {
		if (open !== close && text[i] === close) depth++;
		else if (text[i] === open && (open !== close || i < at) && (open === close || !--depth)) return i;
	}
	return undefined;
}

/**
 * The questions in a line, as [start, end]. A question ends its sentence, or stands in brackets or
 * quotation marks inside a longer one, which then are the question. A "(?)" in the middle of a
 * sentence doubts it without ending it, so the sentence is lifted whole.
 */
export function questionSpans(line: string): [number, number][] {
	const parts: [number, number][] = [];
	let doubted = false;
	for (const { segment, index } of sentences.segment(line)) {
		if (doubted) parts.at(-1)![1] = index + segment.length;
		else parts.push([index, index + segment.length]);
		doubted = /\(\?+\)\s*$/.test(segment);
	}
	const spans: [number, number][] = [];
	for (const [from, to] of parts) {
		let start = from;
		let end = from + line.slice(from, to).trimEnd().length;
		const asked = /\?[?!‽]*([)\]"”'’*]*)$/.exec(line.slice(start, end));
		if (!asked) {
			if (/\(\?+\)/.test(line.slice(start, end))) spans.push([start, end]);
			continue;
		}
		const goesOn = /^\s*[\p{Ll},;:–—]/u.test(line.slice(end));
		// Closers whose openers are in an earlier sentence stay behind.
		while (end > start && OPENERS[line[end - 1]] && opening(line.slice(start, end), end - start - 1) === undefined) end--;
		const inside = opening(line.slice(start, end), end - start - 1);
		if (goesOn && inside) start += inside;
		// So do openers the sentence never closes.
		for (const [open, close] of ['()', '“”']) {
			let depth = 0;
			for (let i = end - 1; i >= start; i--) {
				if (line[i] === close) depth++;
				else if (line[i] === open && --depth < 0) { start = i + 1; break; }
			}
		}
		start += /^\s*(?:[-–—•*]\s*)?/.exec(line.slice(start, end))![0].length;
		if (line[start] === '"' && line.slice(start, end).split('"').length % 2 === 0) start++;
		spans.push([start, end]);
	}
	return spans;
}

function questions(blocks: Block[]): Passage[] {
	const found: Passage[] = [];
	for (const block of blocks) {
		let offset = 0;
		for (const line of block.text.split('\n')) {
			for (const [start, end] of questionSpans(line)) {
				if (LETTER.test(line.slice(start, end))) found.push(lift(block, offset + start, offset + end));
			}
			offset += line.length + 1;
		}
	}
	return found;
}

/** Where the aside opened at `start` of paragraph `from` closes, if it does: in that paragraph or, for one that runs on, a later one. */
function closing(blocks: Block[], from: number, start: number): { block: number; end: number } | undefined {
	let depth = 0;
	let read = 0;
	for (let b = from; b < blocks.length && blocks[b].quote === blocks[from].quote && read <= LONGEST; b++) {
		const { text } = blocks[b];
		for (let i = b === from ? start : 0; i < text.length; i++) {
			if (text[i] === '(') depth++;
			else if (text[i] === ')' && !--depth) return { block: b, end: i + 1 };
		}
		read += text.length;
	}
	return undefined;
}

/** Asides with every layer of brackets they are written in: "((this))" is one, and so is "((this)" with a bracket missing. */
function parentheticals(blocks: Block[]): Passage[] {
	const found: Passage[] = [];
	let b = 0;
	let i = 0;
	while (b < blocks.length) {
		const { text } = blocks[b];
		const start = text.indexOf('(', i);
		if (start < 0) { b++; i = 0; continue; }
		// Brackets in a row open together; those never closed still belong to the aside.
		let layer = start;
		let close = closing(blocks, b, layer);
		while (!close && text[layer + 1] === '(') close = closing(blocks, b, ++layer);
		if (!close) { i = layer + 1; continue; }
		const last = blocks[close.block];
		while (last.text[close.end] === ')') close.end++;
		const passage = joined(blocks.slice(b, close.block + 1).map((block, n) => lift(block, n ? 0 : start, b + n === close.block ? close.end : block.text.length)));
		// "book(s)" is one word, "(a)" a list's letter.
		if (!/[\p{L}\p{N}]/u.test(text[start - 1] ?? '') && /\p{L}.*\p{L}/su.test(passage.text)) found.push(passage);
		b = close.block;
		i = close.end;
	}
	return found;
}

/** A word of capitals. Handles, tags, addresses and names such as "3D" or "iOS" are not. */
const CAPS_WORD = /(?<![\p{L}\p{N}@#_/.-])\p{Lu}[\p{Lu}\p{M}]*(?:['’&-]\p{Lu}+)*(?![\p{L}\p{N}_@])/gu;
/** Written in capitals because that is their spelling, though the same letters are also a word. */
const ACRONYMS = new Set(['ai', 'aim', 'alt', 'am', 'aria', 'at', 'captcha', 'did', 'et', 'fyi', 'hci', 'imo', 'it', 'lol', 'ok', 'omg', 'pace', 'pm', 're', 'rip', 'us', 'xyz']);
/** Longer than acronyms get: shouted even when no post has the word in lower case. */
const LONG_WORD = 7;

/** How often posts write each word in lower case and in capitals. */
export type Vocabulary = Map<string, { lower: number; caps: number }>;

const spelled = (word: string) => word.toLowerCase().replace(/’/g, "'");

export function vocabulary(texts: Iterable<Block[]>): Vocabulary {
	const words: Vocabulary = new Map();
	const add = (word: string, how: 'lower' | 'caps') => {
		const key = spelled(word);
		const uses = words.get(key) ?? { lower: 0, caps: 0 };
		uses[how]++;
		words.set(key, uses);
	};
	for (const blocks of texts) for (const { text } of blocks) {
		for (const [word] of text.matchAll(/(?<!\p{L})\p{Ll}[\p{Ll}'’]*(?!\p{L})/gu)) add(word, 'lower');
		for (const [word] of text.matchAll(CAPS_WORD)) add(word, 'caps');
	}
	return words;
}

function allcaps(blocks: Block[], words: Vocabulary): Passage[] {
	const found: Passage[] = [];
	const shouted = (word: string, alone: boolean) => {
		const key = spelled(word);
		if (word.length < 2 || ACRONYMS.has(key) || !/[aeiouyàáâäæèéêëìíîïòóôöùúûü]/.test(key)) return false;
		// A word posts mostly write in lower case is in capitals by choice; one mostly in capitals is an acronym.
		const { lower, caps } = words.get(key) ?? { lower: 0, caps: 0 };
		return (word.length >= LONG_WORD && !word.includes('-')) || (lower > (alone ? 1 : 0) && lower >= caps);
	};
	for (const block of blocks) {
		const { text } = block;
		const caps = [...text.matchAll(CAPS_WORD)].map((match) => ({ word: match[0], start: match.index, end: match.index + match[0].length }));
		for (let i = 0; i < caps.length; ) {
			const run = [caps[i++]];
			// Capitals with only spaces, figures and marks between them are one passage.
			while (i < caps.length && /^[^\p{L}]{1,6}$/u.test(text.slice(run.at(-1)!.end, caps[i].start))) run.push(caps[i++]);
			// "SO GOOD, I think": the I belongs to what follows.
			while (run.length > 1 && run.at(-1)!.word.length === 1 && /[^\s]/.test(text.slice(run.at(-2)!.end, run.at(-1)!.start))) run.pop();
			if (!run.some(({ word }) => shouted(word, run.length === 1))) continue;
			const start = run[0].start;
			let end = run.at(-1)!.end;
			end += /^[?!]*/.exec(text.slice(end))![0].length;
			// Close a bracket the passage opened.
			if (text[end] === ')' && text.slice(start, end).lastIndexOf('(') > text.slice(start, end).lastIndexOf(')')) end++;
			found.push(lift(block, start, end));
		}
	}
	return found;
}

/** Casey's own accounts: their posts are on the site as posts already. */
const OWN_HANDLES = new Set([`@${ATPROTO_HANDLE}`, fediverseHandle()]);
/** Types whose title is someone else's: the page or post they point at. */
const TITLED_BY_OTHERS = new Set<Post['type']>(['like', 'repost', 'reply', 'bookmark']);

type Source = Omit<PassageGroup, 'passages'> & { blocks: Block[] };

/** Everything to read: each post's title and words, then the saved posts it holds, each once however often it was liked or shared. */
function sources(posts: Post[]): Source[] {
	const found: Source[] = [];
	const seen = new Set<string>();
	for (const post of posts) {
		const about = { href: getPostPermalink(post), date: post.date.slice(0, 10), type: post.type };
		const page: Block[] = [];
		const onPage = (blocks: Block[]) => { for (const block of blocks) block.page = page; page.push(...blocks); return blocks; };
		const blocks = textBlocks(renderContent(post.content, post.contentFormat));
		if (post.title && !TITLED_BY_OTHERS.has(post.type)) blocks.unshift({ text: post.title, ai: [], quote: 0 });
		onPage(blocks);
		// A block saved on Are.na is mostly someone else's words, as the feed's "by Casey" has it.
		const saved = post.type === 'bookmark' && !authored(post);
		found.push({ ...about, ...(saved ? { from: 'Are.na' } : {}), blocks });
		for (const snapshot of flattenSocialSnapshots(post.socialSnapshots ?? [])) {
			// What its author put behind a warning is only read on the post itself.
			if (snapshot.warning || OWN_HANDLES.has(snapshot.author.handle) || seen.has(snapshot.author.handle + snapshot.html)) continue;
			seen.add(snapshot.author.handle + snapshot.html);
			found.push({ ...about, from: snapshot.author.name.trim() || snapshot.author.handle, blocks: onPage(textBlocks(sanitizePublishingHtml(snapshot.html))) });
		}
	}
	return found;
}

export type Passages = Record<PassageKind, PassageGroup[]>;

const gathered = new WeakMap<Post[], Passages>();

/** Every lens's passages from every post, in the posts' order. Prerendering reuses one parsed list, so it is read once per list. */
export function gatherPassages(posts: Post[]): Passages {
	let passages = gathered.get(posts);
	if (!passages) {
		const all = sources(posts);
		const words = vocabulary(all.map((source) => source.blocks));
		const readers: Record<PassageKind, (blocks: Block[]) => Passage[]> = { quotes, questions, parentheticals, scarequotes, allcaps: (blocks) => allcaps(blocks, words) };
		passages = Object.fromEntries(PASSAGE_KINDS.map((kind) => [kind, all.flatMap(({ blocks, ...about }) => {
			const found = readers[kind](blocks);
			return found.length ? [{ ...about, passages: found }] : [];
		})])) as Passages;
		gathered.set(posts, passages);
	}
	return passages;
}
