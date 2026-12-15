import type { Element, Nodes } from 'hast';

/**
 * A post's HTML as the text of its social copy. Bluesky and Mastodon show text as typed, so
 * the shape of the writing is kept in the marks a reader already knows from plain text:
 *   lists     "- item" (or the mark the post was written with), "1. item", nested by indent
 *   tasks     "- [x] done"
 *   quotes    "> quoted"
 *   code      `inline` in backticks; a block as its own lines
 *   struck    ~~text~~, since dropping the mark would change what the sentence says
 *   rule      ---
 *   tables    cells joined with " | "
 * Bold, italics and headings go out as their words alone, and a link as its words: marks
 * there cost characters without telling the reader anything. Words marked as an AI's
 * (<ai>) go out as words too: plain text has no second face to set them in.
 */
export interface ReadableOptions {
	/** The mark for a bulleted item. */
	bullet?: string;
	/** Called with every link's address, in reading order. */
	onLink?: (href: string) => void;
	/**
	 * Plain text, for readers that take no marks at all (Standard.site's `textContent`): quotes,
	 * code, struck words and rules go out as their words alone, a bulleted item under "•", a task
	 * without its box.
	 */
	plain?: boolean;
}

const SKIPPED = new Set(['script', 'style', 'template', 'noscript', 'head', 'title']);
const BLOCKS = new Set(['p', 'div', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'ul', 'ol', 'li', 'blockquote', 'pre', 'hr', 'table', 'thead', 'tbody', 'tfoot', 'tr', 'section', 'article', 'aside', 'header', 'footer', 'figure', 'figcaption', 'details', 'summary', 'dl', 'dt', 'dd', 'address', 'main', 'nav']);
const isElement = (node: Nodes): node is Element => node.type === 'element';
// <ai> (words an AI wrote) wraps a few words or whole paragraphs; around paragraphs it is a block.
const isBlock = (node: Nodes): boolean => isElement(node) && (BLOCKS.has(node.tagName) || (node.tagName === 'ai' && node.children.some(isBlock)));

/** Every line after the first set in under the mark, so a wrapped item still reads as one. */
const hang = (mark: string, text: string) => mark + text.replace(/\n(?=[^\n])/g, `\n${' '.repeat(mark.length)}`);

export function readableText(tree: Nodes, options: ReadableOptions = {}): string {
	const plain = options.plain === true;
	const bullet = plain ? '•' : options.bullet ?? '-';

	/** Everything written under a node, exactly as it is: for code blocks. */
	function raw(node: Nodes): string {
		if (node.type === 'text') return node.value;
		return 'children' in node ? node.children.map(raw).join('') : '';
	}

	/** Words inside a block. Line breaks typed in the HTML are spaces; only <br> breaks a line. */
	function inline(node: Nodes): string {
		if (node.type === 'text') return node.value.replace(/[ \t\n\r\f]+/g, ' ');
		if (!isElement(node)) return '';
		if (SKIPPED.has(node.tagName)) return '';
		if (node.tagName === 'br') return '\n';
		if (node.tagName === 'input') return node.properties.type === 'checkbox' && !plain ? (node.properties.checked ? '[x] ' : '[ ] ') : '';
		if (node.tagName === 'a' && typeof node.properties.href === 'string') options.onLink?.(node.properties.href);
		const text = node.children.map(inline).join('');
		if (plain) return text;
		if (node.tagName === 'code' && text.trim()) return `\`${text}\``;
		if ((node.tagName === 'del' || node.tagName === 's') && text.trim()) return `~~${text.trim()}~~`;
		return text;
	}
	const tidy = (text: string) => text.replace(/[ \t]+/g, ' ').replace(/ *\n */g, '\n').trim();

	/** The blocks under a node, in order: runs of loose words become paragraphs of their own. */
	function parts(node: Nodes): string[] {
		if (!('children' in node)) return [];
		const found: string[] = [];
		let run = '';
		const flush = () => { const text = tidy(run); if (text) found.push(text); run = ''; };
		for (const child of node.children) {
			if (isBlock(child)) { flush(); found.push(...block(child as Element)); }
			else run += inline(child);
		}
		flush();
		return found;
	}

	function list(node: Element): string {
		const ordered = node.tagName === 'ol';
		let number = Number(node.properties.start ?? 1) || 1;
		const lines: string[] = [];
		for (const item of node.children) {
			if (!isElement(item) || item.tagName !== 'li') continue;
			// An item's own blocks (its words, then a list inside it) sit on following lines.
			const body = parts(item).join('\n');
			lines.push(hang(ordered ? `${number++}. ` : `${bullet} `, body).trimEnd());
		}
		return lines.join('\n');
	}

	function table(node: Element): string {
		const rows: string[] = [];
		(function walk(parent: Element) {
			for (const child of parent.children) {
				if (!isElement(child)) continue;
				if (child.tagName === 'tr') {
					const cells = child.children.filter(isElement).map((cell) => parts(cell).join(' ').replace(/\n/g, ' '));
					if (cells.some(Boolean)) rows.push(cells.join(' | '));
				} else walk(child);
			}
		})(node);
		return rows.join('\n');
	}

	function block(node: Element): string[] {
		if (SKIPPED.has(node.tagName)) return [];
		const one = (text: string) => (text ? [text] : []);
		switch (node.tagName) {
			case 'ul': case 'ol': return one(list(node));
			case 'table': return one(table(node));
			case 'hr': return plain ? [] : ['---'];
			case 'pre': return one(raw(node).replace(/^\n+|\s+$/g, ''));
			case 'blockquote': if (plain) return parts(node);
				return one(parts(node).join('\n\n').split('\n').map((line) => (line ? `> ${line}` : '>')).join('\n'));
			// A term and what it means read as one entry.
			case 'dl': return one(parts(node).join('\n'));
			default: return parts(node);
		}
	}

	return parts(tree).join('\n\n').replace(/\n{3,}/g, '\n\n').trim();
}

/** The mark a Markdown post's bulleted lists were typed with, so its copy keeps the writer's own. */
export function typedBullet(markdown: string): string | undefined {
	return /^[ \t]*(?:>[ \t]*)*([*+-])[ \t]+(?![*_-][ \t]*(?:[*_-][ \t]*)+$)\S/m.exec(markdown)?.[1];
}
