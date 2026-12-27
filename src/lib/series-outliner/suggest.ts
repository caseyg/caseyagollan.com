import type { EditorChange, TextEditorAdapter } from '@ui-sdk/core/trigger-menu';
import type { LexicalEditor } from 'lexical';
import { $cursorLine, $cursorOffset } from './editor';
import { $linkOf, type LineNode } from './nodes';
import { HEADING } from './rows';

/**
 * What opens the suggestions. `[[` lists posts and drafts, `#` at the start of a line lists tags, and
 * a line's own words list what they could be: that last one has no mark to type, so the menu is told
 * of one (`WORDS`) that is never in the document.
 */
export const WORDS = '\uE000';
export type Suggests = 'link' | 'tag' | 'words';

/** How much of a line is written before its words are looked up. */
const ENOUGH = 2;

interface Place {
	line: LineNode;
	/** The line's words up to the cursor, as the menu reads them. */
	text: string;
	/** The mark put before them. */
	mark: number;
}

function $place(): Place | null {
	const line = $cursorLine();
	if (!line) return null;
	if ($linkOf(line)) return { line, text: '\uFFFC', mark: 0 };
	const whole = line.getTextContent();
	const text = whole.slice(0, $cursorOffset(line));
	// Only at the end of the words, so moving through a line written before asks nothing.
	const words = text === whole && text.trim().length >= ENOUGH && (line.getDepth() === HEADING || !text.startsWith('#'));
	return { line, text: (words ? WORDS : '') + text, mark: words ? 1 : 0 };
}

/** The outliner as ui-sdk's trigger menu reads it: one line at a time, offsets counted from its start. */
export function suggestAdapter(editor: LexicalEditor, element: HTMLElement): TextEditorAdapter {
	const place = <T>(read: (at: Place) => T): T | null => editor.getEditorState().read(() => {
		const at = $place();
		return at && read(at);
	});
	const elementOf = (line: LineNode) => editor.getElementByKey(line.getKey());

	return {
		element,
		textBefore: (length) => place(({ text }) => ({ text: text.slice(-length), offset: Math.max(0, text.length - length) })),
		selection: () => (document.activeElement === element ? place(({ text }) => ({ start: text.length, end: text.length })) : null),
		rectAt: (offset) => place(({ line, mark }) => {
			const holder = elementOf(line);
			if (!holder) return null;
			let left = Math.max(0, offset - mark);
			const walker = document.createTreeWalker(holder, NodeFilter.SHOW_TEXT);
			for (let node = walker.nextNode() as Text | null; node; node = walker.nextNode() as Text | null) {
				if (left > node.length) {
					left -= node.length;
					continue;
				}
				const range = document.createRange();
				range.setStart(node, left);
				range.collapse(true);
				const { x, y, width, height } = range.getBoundingClientRect();
				if (height) return { x, y, width, height };
				break;
			}
			const { x, y, width, height } = holder.getBoundingClientRect();
			return { x, y, width, height };
		}),
		// Choosing links the whole line, which the outliner does itself.
		replace: () => {},
		subscribe(listener) {
			let before = place(({ line, text }) => ({ key: line.getKey(), text }));
			const composing = (type: 'compositionstart' | 'compositionend') => () => listener({ type });
			const start = composing('compositionstart');
			const end = composing('compositionend');
			element.addEventListener('compositionstart', start);
			element.addEventListener('compositionend', end);
			const stop = editor.registerUpdateListener(({ tags }) => {
				const now = place(({ line, text }) => ({ key: line.getKey(), text }));
				let change: EditorChange = { type: 'selection' };
				if (now && before && now.key === before.key && now.text !== before.text) {
					const from = commonStart(before.text, now.text);
					change = { type: 'input', inserted: now.text.slice(from), range: { start: from, end: before.text.length }, user: !tags.has('historic') };
				}
				before = now;
				listener(change);
			});
			return () => {
				stop();
				element.removeEventListener('compositionstart', start);
				element.removeEventListener('compositionend', end);
			};
		},
		composing: () => editor.isComposing()
	};
}

function commonStart(a: string, b: string): number {
	let at = 0;
	while (at < a.length && at < b.length && a[at] === b[at]) at++;
	return at;
}

/** What is being typed on the cursor's line that something could be suggested for. */
export interface Typed {
	suggests: Suggests;
	query: string;
	/** The line is a series' own. */
	heading: boolean;
	/** The series the line is in, in a document of several. */
	series: string | null;
}

export function $typed(): Typed | null {
	const at = $place();
	if (!at || at.text === '\uFFFC') return null;
	const words = at.text.slice(at.mark);
	const mark = words.lastIndexOf('[[');
	const [suggests, query]: [Suggests, string] | [null, ''] = mark >= 0 ? ['link', words.slice(mark + 2)] : words.startsWith('#') ? ['tag', words.slice(1)] : at.mark ? ['words', words] : [null, ''];
	if (!suggests) return null;
	return { suggests, query, heading: at.line.getDepth() === HEADING, series: $seriesOver(at.line) };
}

function $seriesOver(from: LineNode): string | null {
	for (let line: LineNode | null = from; line; line = line.getPreviousSibling() as LineNode | null) if (line.getDepth() === HEADING) return line.getTextContent().replace(/^#/, '').trim();
	return null;
}
