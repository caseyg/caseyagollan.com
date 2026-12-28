/**
 * How a post made from a video sets its pictures: `stacked`, each one under its paragraph at the
 * text's width, or `beside`, each one beside its paragraph with a divider after the pair. Both are
 * plain Markdown (a figure placed right goes before the words it sits beside), so a post can go
 * from one to the other at any time, and what is written by hand stays.
 */
import type { ImageSize } from './image-size';
import { parseFigure, serializeFigure, type Figure, type FigureAlign } from './markdown-figure';

export type PostLayout = 'stacked' | 'beside';
export const isPostLayout = (value: unknown): value is PostLayout => value === 'stacked' || value === 'beside';

/** The divider, as the rich editor writes one. */
export const DIVIDER = '---';

/** How a picture sits beside words: one taller than wide, such as a phone's screen, takes less of the width. */
export const besideAlign = (size: ImageSize | undefined): FigureAlign => (size && size.height > size.width ? 'narrow' : 'right');

const isDivider = (block: string | undefined) => !!block && /^(?:-{3,}|\*{3,}|_{3,})$/.test(block.trim());
const isHeading = (block: string | undefined) => !!block && /^#{1,6}\s/.test(block);
/** A paragraph, as opposed to any other block. */
const isWords = (block: string | undefined) =>
	!!block?.trim() && !isDivider(block) && !/^(?:\s|#{1,6}\s|>|[-*+]\s|\d+[.)]\s|\||!\[|<(?!ai[\s>]))/.test(block) && !block.includes('```');

/** Blocks at even places, the blank lines between them at odd ones. */
const split = (markdown: string) => markdown.split(/(\n{2,})/);

/** The figure a block is, if its caption links to a moment of the video. */
function momentFigure(block: string, video: string): Figure | null {
	const figure = block.startsWith('<figure') ? parseFigure(block) : null;
	return figure?.caption.includes(`"${video}#t=`) ? figure : null;
}

/** The place after the paragraphs that follow the figure at `at`. */
function wordsEnd(parts: string[], at: number): number {
	let end = at + 2;
	while (isWords(parts[end])) end += 2;
	return end;
}

/** How the video's pictures are set in the post; nothing when none of them has a paragraph to sit beside. */
export function postLayout(markdown: string, video: string): PostLayout | undefined {
	const parts = split(markdown);
	let found: PostLayout | undefined;
	for (let at = 0; at < parts.length; at += 2) {
		const figure = momentFigure(parts[at], video);
		if (!figure) continue;
		if (figure.align === 'full' ? isWords(parts[at - 2]) : !isWords(parts[at + 2])) return 'stacked';
		if (figure.align !== 'full') found = 'beside';
	}
	return found;
}

/** The post with the video's pictures set the other way. `sizeOf` answers for a figure that doesn't say its size. */
export function arrangePost(markdown: string, video: string, layout: PostLayout, sizeOf: (src: string) => ImageSize | undefined = () => undefined): string {
	const parts = split(markdown);
	const figures = () => parts.flatMap((block, at) => { const figure = at % 2 ? null : momentFigure(block, video); return figure ? [{ at, figure }] : []; });
	const swap = (from: number, to: number, figure: Figure) => { parts[from] = parts[to]; parts[to] = serializeFigure(figure); };

	if (layout === 'beside') {
		/** Up to where paragraphs already have a picture. */
		let taken = -1;
		for (const { at, figure } of figures()) {
			if (figure.align === 'full' && at - 2 > taken && isWords(parts[at - 2])) {
				const size = figure.width && figure.height ? { width: figure.width, height: figure.height } : sizeOf(figure.src);
				swap(at, at - 2, { ...figure, align: besideAlign(size) });
				taken = at;
			} else if (figure.align !== 'full') taken = at + 2;
		}
		// From the end, so the places before stay as they are.
		for (const { at, figure } of figures().reverse()) {
			if (figure.align === 'full') continue;
			const end = wordsEnd(parts, at), last = end - 2;
			if (last > at && !isDivider(parts[end]) && !isHeading(parts[end])) parts.splice(last + 1, 0, '\n\n', DIVIDER);
		}
	} else {
		for (const { at, figure } of figures().reverse()) {
			if (figure.align === 'full' || !isWords(parts[at + 2])) continue;
			const end = wordsEnd(parts, at);
			if (isDivider(parts[end])) parts.splice(end - 1, 2);
			swap(at, at + 2, { ...figure, align: 'full' });
		}
	}
	return parts.join('');
}

const KEY = 'video-post-layout';
/** The layout last picked in this browser. */
export function rememberedLayout(): PostLayout {
	try {
		const stored = localStorage.getItem(KEY);
		if (isPostLayout(stored)) return stored;
	} catch { /* Storage can be blocked. */ }
	return 'stacked';
}
export function rememberLayout(layout: PostLayout): void {
	try { localStorage.setItem(KEY, layout); } catch { /* Not remembered, still used now. */ }
}
