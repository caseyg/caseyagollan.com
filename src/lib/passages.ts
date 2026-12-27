import type { Post } from './posts-types';

/** The lenses that lift words out of posts. Each is a page at `/posts/<kind>/` (`lenses.ts`). */
export const PASSAGE_KINDS = ['quotes', 'questions', 'parentheticals', 'allcaps', 'scarequotes'] as const;
export type PassageKind = (typeof PASSAGE_KINDS)[number];

export const isPassageKind = (value: string): value is PassageKind => (PASSAGE_KINDS as readonly string[]).includes(value);

/** Every passage of a kind, which its page loads once it runs. */
export const passageDataPath = (kind: PassageKind) => `/posts/passages/${kind}.json`;

/** A few words lifted out of a post. */
export interface Passage {
	text: string;
	/** A blockquote, set apart in its post, not marks in the run of a sentence. */
	block?: true;
	/** The words are marked as an AI's: the model named, or empty when the mark names none. */
	ai?: string;
	/** The words just before it, or just after, when its post has the same words elsewhere, in any case: what tells them apart. */
	before?: string;
	after?: string;
}

/** What one post holds, in the order it is written. */
export interface PassageGroup {
	href: string;
	/** The post's day, `2026-12-27`. */
	date: string;
	type: Post['type'];
	/** Whose words they are when it isn't Casey's own writing: the author of a liked, reposted or answered post. */
	from?: string;
	passages: Passage[];
}

/** Only what Casey wrote: nobody else's post, and no words marked as an AI's. */
export function ownPassages(groups: readonly PassageGroup[]): PassageGroup[] {
	return groups
		.filter((group) => group.from === undefined)
		.map((group) => ({ ...group, passages: group.passages.filter((passage) => passage.ai === undefined) }))
		.filter((group) => group.passages.length);
}

/** The groups under one heading per year, in the order given. */
export function passagesByYear(groups: readonly PassageGroup[]): { year: string; groups: PassageGroup[] }[] {
	const years: { year: string; groups: PassageGroup[] }[] = [];
	for (const group of groups) {
		const year = group.date.slice(0, 4);
		const last = years.at(-1);
		if (last?.year === year) last.groups.push(group);
		else years.push({ year, groups: [group] });
	}
	return years;
}

/** Enough words to find a passage by, at each of its ends. */
const ENDS = 6;
const encode = (text: string) => encodeURIComponent(text).replace(/-/g, '%2D');

/** The words a passage is looked for by: all of a short one, or else how it begins and ends. A cut one has no end. */
export function passageEnds(text: string): { start: string; end?: string } {
	const cut = text.endsWith('…');
	const lines = text.split('\n').map((line) => line.trim()).filter(Boolean);
	const first = (lines[0] ?? '').split(' ');
	const last = (lines.at(-1) ?? '').split(' ');
	if (lines.length === 1 && first.length <= ENDS * 2 && !cut) return { start: lines[0] };
	return { start: first.slice(0, ENDS).join(' '), ...(cut ? {} : { end: last.slice(-ENDS).join(' ') }) };
}

/**
 * The end of an address that opens a page at a passage and marks it (a text fragment,
 * `#:~:text=before-,start,end,-after`). Browsers look for the words in any case and take the first,
 * hence `before` and `after`. Browsers without it open the page at its top.
 */
export function textFragment({ text, before, after }: Passage): string {
	const { start, end } = passageEnds(text);
	return `#:~:text=${before ? `${encode(before)}-,` : ''}${encode(start)}${end ? `,${encode(end)}` : ''}${after ? `,-${encode(after)}` : ''}`;
}
