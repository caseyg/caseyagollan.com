/**
 * Editing a bulleted list in a plain text field: the keys an outliner answers to. Each function
 * takes the text and the selection and gives back both as they should be afterwards.
 */

export interface OutlineEdit {
	value: string;
	start: number;
	end: number;
}

const STEP = '  ';
const ITEM = /^([ \t]*)([-*+][ \t]+)?/;

const lineStart = (value: string, at: number) => value.lastIndexOf('\n', at - 1) + 1;
const lineEnd = (value: string, at: number) => {
	const end = value.indexOf('\n', at);
	return end < 0 ? value.length : end;
};

/** Puts `text` in place of the selection, the cursor after it. */
export function insert({ value, start, end }: OutlineEdit, text: string): OutlineEdit {
	const at = start + text.length;
	return { value: value.slice(0, start) + text + value.slice(end), start: at, end: at };
}

/** Tab and Shift+Tab: every line the selection touches moves a step in or out. */
export function indent({ value, start, end }: OutlineEdit, direction: 1 | -1): OutlineEdit {
	const from = lineStart(value, start);
	// A selection that ends at the start of a line doesn't take that line with it.
	const to = lineEnd(value, end > start && value[end - 1] === '\n' ? end - 1 : end);
	let first = 0;
	let total = 0;
	const lines = value.slice(from, to).split('\n').map((line, index) => {
		let change = 0;
		let next = line;
		if (direction > 0) {
			if (line.trim()) { next = STEP + line; change = STEP.length; }
		} else {
			const lead = /^(\t| {1,2})/.exec(line)?.[0] ?? '';
			next = line.slice(lead.length);
			change = -lead.length;
		}
		if (index === 0) first = change;
		total += change;
		return next;
	});
	const moved = value.slice(0, from) + lines.join('\n') + value.slice(to);
	return { value: moved, start: Math.max(from, start + first), end: Math.max(from, end + total) };
}

/**
 * Enter: the next line starts a new item at the same depth. On an item with nothing written, it
 * steps the item out instead, and at the outermost depth clears it.
 */
export function newline(edit: OutlineEdit): OutlineEdit {
	const { value, start, end } = edit;
	const from = lineStart(value, start);
	const line = value.slice(from, lineEnd(value, start));
	const [lead, space = '', bullet] = ITEM.exec(line) ?? [''];
	if (!bullet) return insert(edit, `\n${space}`);
	if (start === end && !line.slice(lead.length).trim()) {
		if (space) return indent(edit, -1);
		return { value: value.slice(0, from) + value.slice(from + line.length), start: from, end: from };
	}
	// Before the bullet, Enter opens a line above and leaves this item as it is.
	if (start < from + lead.length) return insert(edit, '\n');
	return insert(edit, `\n${space}${bullet}`);
}

/** Wraps the selection as a link. Without an address, a placeholder is left selected to type over. */
export function link({ value, start, end }: OutlineEdit, href = ''): OutlineEdit {
	const words = value.slice(start, end);
	const address = href || 'https://';
	const text = `[${words}](${address})`;
	const next = value.slice(0, start) + text + value.slice(end);
	if (!words) return { value: next, start: start + 1, end: start + 1 };
	if (href) return { value: next, start: start + text.length, end: start + text.length };
	const at = start + words.length + 3;
	return { value: next, start: at, end: at + address.length };
}

/** A picture, set apart from the words around it by a space where there is none. */
export function picture(edit: OutlineEdit, src: string, alt = ''): OutlineEdit {
	// On an empty line (the one after the last item, usually) it joins the item above instead of standing alone.
	if (edit.start === edit.end && !edit.value.slice(lineStart(edit.value, edit.start), lineEnd(edit.value, edit.start)).trim()) {
		const above = edit.value.slice(0, edit.start).trimEnd().length;
		if (above) edit = { ...edit, start: above, end: above };
	}
	const { value, start, end } = edit;
	const before = start > 0 && !/[\s([]/.test(value[start - 1]) ? ' ' : '';
	const after = end < value.length && !/[\s.,;:!?)\]]/.test(value[end]) ? ' ' : '';
	return insert(edit, `${before}![${alt.replace(/[[\]\n]/g, ' ').trim()}](${src})${after}`);
}

/** A web address, as pasted over selected words to link them. */
export const pastedAddress = (text: string) => (/^https?:\/\/\S+$/i.test(text.trim()) ? text.trim() : null);

/** The smallest replacement that turns `before` into `after`, so a text field can take it as one typed change. */
export function change(before: string, after: string): { from: number; to: number; text: string } {
	let from = 0;
	const most = Math.min(before.length, after.length);
	while (from < most && before[from] === after[from]) from++;
	let tail = 0;
	while (tail < most - from && before[before.length - 1 - tail] === after[after.length - 1 - tail]) tail++;
	return { from, to: before.length - tail, text: after.slice(from, after.length - tail) };
}

/** Where something dropped at `offset` goes: after the item's bullet, and at the end of a word rather than inside it. */
export function dropPlace(value: string, offset: number): number {
	let at = Math.max(0, Math.min(offset, value.length));
	const from = lineStart(value, at);
	const lead = (ITEM.exec(value.slice(from, lineEnd(value, at))) ?? [''])[0].length;
	if (at < from + lead) return from + lead;
	if (at > from + lead && /\S/.test(value[at - 1] ?? ' ')) while (at < value.length && /\S/.test(value[at])) at++;
	return at;
}
