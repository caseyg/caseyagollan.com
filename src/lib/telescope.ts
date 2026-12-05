/**
 * Telescopic text: a sentence whose marked words unfold into longer wording when pressed, which
 * may hold more words that unfold. It is written as a Markdown bulleted list. The lines of one
 * depth read on as one text, a space between them; a line with lines nested under it is a fold,
 * and the nested lines are what it becomes. Inside a line, `[words](address)` is a link and
 * `![description](address)` a picture.
 */

export interface TelescopeNode {
	/** The line as written: what shows while folded, or the words themselves when nothing is nested. */
	text: string;
	children: TelescopeNode[];
}

export type TelescopeInline =
	| { type: 'text'; text: string }
	| { type: 'link'; text: string; href: string }
	| { type: 'image'; alt: string; src: string };

const BULLET = /^([ \t]*)[-*+][ \t]+(.*)$/;
const TAB = 2;

const width = (indent: string) => [...indent].reduce((sum, char) => sum + (char === '\t' ? TAB : 1), 0);

/** Reads the list. Depth is by indentation, however many spaces a step is; a line that isn't a list item carries on the item above it. */
export function parseTelescope(source: string): TelescopeNode[] {
	const roots: TelescopeNode[] = [];
	const open: { indent: number; node: TelescopeNode }[] = [];
	for (const line of source.replace(/\r\n?/g, '\n').split('\n')) {
		if (!line.trim()) continue;
		const item = BULLET.exec(line);
		if (!item) {
			const last = open.at(-1)?.node;
			if (last) last.text = `${last.text} ${line.trim()}`.trim();
			else roots.push({ text: line.trim(), children: [] }), open.push({ indent: 0, node: roots[0] });
			continue;
		}
		const indent = width(item[1]);
		const node: TelescopeNode = { text: item[2].trim(), children: [] };
		if (!node.text) continue;
		while (open.length && open[open.length - 1].indent >= indent) open.pop();
		(open.at(-1)?.node.children ?? roots).push(node);
		open.push({ indent, node });
	}
	return roots;
}

/** Writes the list back, two spaces a step. */
export function serializeTelescope(nodes: TelescopeNode[], depth = 0): string {
	return nodes.map((node) => `${'  '.repeat(depth)}- ${node.text}\n${serializeTelescope(node.children, depth + 1)}`).join('');
}

const INLINE = /(!?)\[([^\]\n]*)\]\(\s*<?([^\s()<>]+(?:\([^\s()<>]*\)[^\s()<>]*)*)>?\s*\)/g;

/** Addresses a link may lead to: the web, mail, a phone, or a place on this site. */
export function safeHref(value: string): string | null {
	if (/^(https?:\/\/|mailto:|tel:)/i.test(value)) return value;
	if (/^[/#](?!\/)/.test(value)) return value;
	return null;
}

/** Addresses a picture may come from: the web, this site, or (while trying things out) the browser's own memory. */
export function safeImage(value: string): string | null {
	if (/^(https?:\/\/|blob:)/i.test(value)) return value;
	if (/^\/(?!\/)/.test(value)) return value;
	return null;
}

/** A line's words, links and pictures in order. A link or picture whose address isn't allowed stays as written. */
export function parseInline(text: string): TelescopeInline[] {
	const parts: TelescopeInline[] = [];
	const say = (words: string) => {
		if (!words) return;
		const last = parts.at(-1);
		if (last?.type === 'text') last.text += words;
		else parts.push({ type: 'text', text: words });
	};
	let from = 0;
	for (const match of text.matchAll(INLINE)) {
		const [whole, bang, words, address] = match;
		say(text.slice(from, match.index));
		from = match.index + whole.length;
		if (bang) {
			const src = safeImage(address);
			if (src) parts.push({ type: 'image', alt: words, src });
			else say(whole);
		} else {
			const href = safeHref(address);
			if (href && words) parts.push({ type: 'link', text: words, href });
			else say(whole);
		}
	}
	say(text.slice(from));
	return parts;
}

/** A line as plain words: a link's words, a picture's description. */
export const inlineText = (text: string) => parseInline(text).map((part) => (part.type === 'image' ? part.alt : part.text)).join('');

/** The whole text as it reads before anything is unfolded. */
export const foldedText = (nodes: TelescopeNode[]) => nodes.map((node) => inlineText(node.text)).filter(Boolean).join(' ');

export const MAX_TELESCOPE_BYTES = 64 * 1024;

/** Text as it is kept: Unix line ends, no trailing spaces, one newline at the end. Null when it holds no line or is too long. */
export function cleanTelescope(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const text = `${value.replace(/\r\n?/g, '\n').replace(/[ \t]+$/gm, '').replace(/^\n+|\n+$/g, '')}\n`;
	if (new TextEncoder().encode(text).length > MAX_TELESCOPE_BYTES) return null;
	return parseTelescope(text).length ? text : null;
}

/** Whether a line holds a link or a picture, so that what is written differs from what shows. */
export const hasMarkup = (text: string) => parseInline(text).some((part) => part.type !== 'text');

/**
 * The list with one line's words changed. `path` is the line's place, counted from 0 at each
 * depth ("1.0.2"). Emptied, a line with nothing under it is taken out; one that unfolds keeps
 * its words, since what it unfolds into would have nowhere to go. An unknown place changes nothing.
 */
export function editTelescope(source: string, path: string, text: string): string {
	const roots = parseTelescope(source);
	const steps = path.split('.').map(Number);
	let list = roots;
	for (const step of steps.slice(0, -1)) {
		const node = list[step];
		if (!node) return source;
		list = node.children;
	}
	const last = steps[steps.length - 1];
	const node = list[last];
	if (!node) return source;
	const words = text.replace(/\s*\n\s*/g, ' ').trim();
	if (words) node.text = words;
	else if (!node.children.length) list.splice(last, 1);
	else return source;
	return serializeTelescope(roots);
}

/** A picture kept for the text. */
export interface TelescopePicture {
	url: string;
	/** The file's name when it was added. */
	name: string;
	/** When it was added, ISO. */
	added: string;
}

/** The address of every picture the text shows, wherever in the list it is. */
export function picturesIn(source: string): Set<string> {
	const found = new Set<string>();
	const walk = (nodes: TelescopeNode[]) => {
		for (const node of nodes) {
			for (const part of parseInline(node.text)) if (part.type === 'image') found.add(part.src);
			walk(node.children);
		}
	};
	walk(parseTelescope(source));
	return found;
}

/** Kept pictures apart by whether the text shows them, newest first in each. */
export function groupPictures<T extends TelescopePicture>(pictures: T[], source: string): { used: T[]; unused: T[] } {
	const shown = picturesIn(source);
	const newest = [...pictures].sort((a, b) => b.added.localeCompare(a.added));
	return { used: newest.filter((picture) => shown.has(picture.url)), unused: newest.filter((picture) => !shown.has(picture.url)) };
}
