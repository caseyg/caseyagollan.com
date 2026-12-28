import { textFragment } from './passages';

/** What Pagefind knows of a page that was found, as far as its passages need it. */
export interface FoundPage {
	url: string;
	meta: Record<string, string | undefined>;
	/** The page's words. A word's place in them is what `location` counts. */
	content: string;
	/** The words with `<` and `>` escaped, and zero-width spaces between those of a language written without spaces. */
	raw_content?: string;
	excerpt?: string;
	weighted_locations?: { location: number; balanced_score: number }[];
	/** Every element with an id. */
	anchors?: { element: string; id: string; text?: string; location: number }[];
}

/** Words of a page, and whether they were searched for. */
export interface PassagePart { text: string; match: boolean }

export interface SearchPassage {
	/** The page's address, opening at these words. */
	href: string;
	/** The heading they are under, unless it is the page's title. */
	section?: string;
	parts: PassagePart[];
	/** Its text goes on before it, or after it in the middle of a sentence. */
	cutBefore?: true;
	cutAfter?: true;
	/** How well they answer the search, to pick the few shown first. */
	score: number;
}

/** Words in a passage, and how many of them come before its first match. */
const LENGTH = 30;
const LEAD = 8;
/** Words either side of a match that tell it from the same word elsewhere. */
const AROUND = 4;

/** Ids the search index gives to headings that have none on their page (`headingIds`): they name a section but aren't an address. */
const INDEX_ID = 'search-heading-';

/** Gives every heading an id, since Pagefind only takes note of elements that have one. */
export function headingIds(html: string): string {
	let count = 0;
	return html.replace(/<(h[1-6])(?=[\s>])(?![^>]*\sid=)/gi, (tag) => `${tag} id="${INDEX_ID}${++count}"`);
}

const wordCount = (text: string) => text.split(/\s+/).filter(Boolean).length;
const comparable = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const trimmedStart = (text: string) => text.replace(/^[^\p{L}\p{N}]+/u, '');
const trimmedEnd = (text: string) => text.replace(/[^\p{L}\p{N}]+$/u, '');
const trimmed = (text: string) => trimmedStart(trimmedEnd(text));
/** The end of a sentence, or of a block: Pagefind puts a full stop after those that have none. */
const ends = (word = '') => /[.!?:;]["'”’)\]]*$/.test(word);

/** A page's words as Pagefind counts them, and what goes between them. */
function pageWords({ content, raw_content = '' }: FoundPage): { words: string[]; space: string } {
	if (raw_content.includes('\u200B')) return { words: raw_content.split('\u200B').map((word) => word.replace(/<\/?mark>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>')), space: '' };
	return { words: content.split(/[^\S\uFEFF]+/), space: ' ' };
}

/**
 * Every place in a page that a search found, in reading order. Matches close together share a
 * passage, passages never overlap, and none runs on into the next heading's text. Pagefind's own
 * sub-results stop at one per heading that has an id, which most posts have none of.
 */
export function searchPassages(page: FoundPage): SearchPassage[] {
	const found = new Map<number, number>();
	for (const { location, balanced_score } of page.weighted_locations ?? []) found.set(location, (found.get(location) ?? 0) + balanced_score);
	if (!found.size) return [];
	const { words, space } = pageWords(page);

	const headings = (page.anchors ?? [])
		.filter((anchor) => /^h[1-6]$/i.test(anchor.element) && anchor.text?.trim())
		.sort((a, b) => a.location - b.location);
	const title = comparable(page.meta.title ?? '');
	const sections = [
		{ start: 0, from: 0, heading: undefined as (typeof headings)[number] | undefined },
		...headings.map((heading) => ({ start: heading.location, from: heading.location + wordCount(heading.text!), heading }))
	].map((section, i, all) => ({ ...section, to: all[i + 1]?.start ?? words.length }));

	const passages: SearchPassage[] = [];
	const titleOnly: SearchPassage[] = [];
	for (const { start, from, to, heading } of sections) {
		const isTitle = !!heading && comparable(heading.text!) === title;
		const section = isTitle ? undefined : heading?.text?.trim();
		const add = (list: SearchPassage[], begin: number, end: number, at: number[]) => {
			const parts: PassagePart[] = [];
			for (let i = begin; i < end; i++) {
				const match = found.has(i);
				const last = parts.at(-1);
				if (last?.match === match) last.text += space + words[i];
				else {
					if (last && !last.match) last.text += space;
					parts.push({ text: (last?.match ? space : '') + words[i], match });
				}
			}
			const stems = new Set(at.map((i) => comparable(words[i] ?? '').slice(0, 4)));
			list.push({
				href: hrefAt(page.url, words, space, at, start, to, heading?.id),
				...(section ? { section } : {}),
				parts,
				...(begin > from ? { cutBefore: true } : {}),
				...(end < to && !ends(words[end - 1]) ? { cutAfter: true } : {}),
				score: stems.size * 1e6 + at.reduce((sum, i) => sum + found.get(i)!, 0)
			});
		};

		const inHeading: number[] = [];
		const inText: number[] = [];
		for (const i of [...found.keys()].sort((a, b) => a - b)) if (i >= start && i < to) (i < from ? inHeading : inText).push(i);
		// Only the heading matched: how its text begins.
		if (inHeading.length && !inText.length) add(isTitle ? titleOnly : passages, from, Math.min(to, from + LENGTH), inHeading);

		let free = from;
		for (let i = 0; i < inText.length;) {
			let begin = Math.max(free, inText[i] - LEAD);
			const end = Math.min(to, begin + LENGTH);
			begin = Math.max(free, end - LENGTH);
			const at = inText.slice(i).filter((place) => place < end);
			add(passages, begin, end, at);
			free = end;
			i += at.length;
		}
	}
	// The title is already the result's name.
	return passages.length ? passages : titleOnly;
}

/** Matches of one passage that its address marks. */
const MARKS = 5;

/**
 * The page's address at a passage's matches, each a text fragment, after the heading's own id where
 * the page has one. The browser scrolls to the first and marks them all.
 */
function hrefAt(url: string, words: string[], space: string, at: number[], start: number, to: number, id?: string): string {
	const anchor = id && !id.startsWith(INDEX_ID) ? id : '';
	const marks = [...new Set(at.slice(0, MARKS).flatMap((place) => {
		const text = trimmed(words[place]);
		if (!text) return [];
		let first = place;
		let last = place;
		while (first > start && place - first < AROUND && !ends(words[first - 1])) first--;
		while (last < to - 1 && last - place < AROUND && !ends(words[last])) last++;
		const before = words.slice(first, place).join(space);
		const after = words.slice(place + 1, last + 1).join(space);
		// The words around only tell a match apart when nothing but a space is between: beside a quote or comma, they are marked with it.
		const apart = !!space && (words[place] === text || (!after && words[place].startsWith(text)));
		const passage = apart
			? { text, before: trimmedStart(before), after: trimmedEnd(after) }
			: { text: trimmed(words.slice(first, last + 1).join(space)) };
		return [textFragment(passage).slice('#:~:'.length)];
	}))];
	if (!marks.length) return anchor ? `${url}#${anchor}` : url;
	return `${url}#${anchor}:~:${marks.join('&')}`;
}

/** Where a page's title leads: to the best of its passages, or to its top when only the title matched. */
export function bestHref(page: Pick<FoundPage, 'url'>, passages: readonly SearchPassage[]): string {
	const marked = passages.filter((passage) => passage.parts.some((part) => part.match) || passage.section);
	return marked.toSorted((a, b) => b.score - a.score)[0]?.href ?? page.url;
}

/** The passages shown before the rest are asked for: the best ones, still in reading order. One left over isn't worth asking for. */
export function firstPassages(passages: readonly SearchPassage[], limit = 5): SearchPassage[] {
	if (passages.length <= limit + 1) return [...passages];
	const best = new Set([...passages].sort((a, b) => b.score - a.score).slice(0, limit));
	return passages.filter((passage) => best.has(passage));
}
