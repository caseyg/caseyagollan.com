/** What was said in a video, from the pieces a speech model hears to the paragraphs of a post. */

/** A sentence, or as much of one as was heard, in seconds from the start of the video. */
export interface Segment { start: number; end: number; text: string }
export interface Paragraph { start: number; end: number; text: string }

/** As long as one piece of sound may be: Cloudflare's media transformations cut no more at a time. */
export const WINDOW = 60;
/** A piece starts again where the last one's cut-off words began, as long as that gets it on by this much. */
const ADVANCE = 20;
/** How a sentence ends. */
const ENDS = /[.!?…]["'”’)]?$/;

/**
 * What to keep of what was heard in the piece that began at `from`, and where the next one begins.
 * The piece's end cuts whoever is speaking off, so its last words are left for the next piece to
 * hear whole.
 */
export function settleWindow(heard: Segment[], from: number, duration: number): { kept: Segment[]; next: number } {
	const end = from + WINDOW;
	if (end >= duration) return { kept: heard, next: duration };
	const last = heard.at(-1);
	const cut = last && (last.end > end - 1.5 || !ENDS.test(last.text)) && last.start - from > ADVANCE;
	return cut ? { kept: heard.slice(0, -1), next: last.start } : { kept: heard, next: end };
}

interface Word { start: number; end: number; word: string }

/**
 * What a speech model heard, as sentences. Its own segments break off anywhere and can last half a
 * minute, so they are read word by word: by the words' own times where it gives them, else spread
 * over the segment.
 */
export function sentences(segments: (Segment & { words?: Word[] })[]): Segment[] {
	const found: Segment[] = [];
	let open: Word[] = [];
	const close = () => {
		if (open.length) found.push({ start: open[0].start, end: open.at(-1)!.end, text: open.map((one) => one.word.trim()).join(' ') });
		open = [];
	};
	for (const segment of segments) {
		const said = segment.text.split(/\s+/).filter(Boolean);
		const each = (segment.end - segment.start) / Math.max(1, said.length);
		const words = segment.words?.length ? segment.words : said.map((word, index) => ({ word, start: segment.start + index * each, end: segment.start + (index + 1) * each }));
		for (const word of words) {
			open.push(word);
			if (ENDS.test(word.word.trim())) close();
		}
	}
	close();
	return found;
}

const words = (text: string) => text.split(/\s+/).filter(Boolean).length;

/**
 * Groups what was said into paragraphs: a new one at the end of a sentence once there is enough,
 * in words or, for someone who talks slowly over what they are showing, in time; sooner after a
 * long pause. Each gets a picture, so this also sets how often there is one. Unless this is `all` there is, the paragraph still being said is left over.
 */
export function paragraphs(segments: Segment[], all: boolean): { done: Paragraph[]; rest: Segment[] } {
	const done: Paragraph[] = [];
	let open: Segment[] = [];
	const text = () => open.map((one) => one.text.trim()).filter(Boolean).join(' ').replace(/\s+/g, ' ');
	const close = () => {
		if (text()) done.push({ start: open[0].start, end: open.at(-1)!.end, text: text().replace(/^\p{Ll}/u, (letter) => letter.toUpperCase()) });
		open = [];
	};
	for (const [index, segment] of segments.entries()) {
		open.push(segment);
		const next = segments[index + 1];
		if (!next) break;
		const count = words(text());
		const pause = next.start - segment.end;
		const long = segment.end - open[0].start;
		const whole = ENDS.test(segment.text) && (count >= 70 || (long >= 20 && count >= 12));
		if (whole || (pause >= 1.5 && count >= 25) || count >= 140) close();
	}
	if (all) close();
	return { done, rest: open };
}

const sounds = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').split(/\s+/).filter(Boolean);
/** As many words as two pieces of sound may both hold, where the second starts a little early. */
const OVERLAP = 8;

/** Takes off the start of a piece the words that already ended the one before it. */
export function withoutRepeat(heard: Segment[], before: string): Segment[] {
	const [first, ...rest] = heard;
	if (!first) return heard;
	const said = sounds(before), text = first.text.split(/\s+/);
	// One word alone may well have been said twice.
	for (let count = Math.min(OVERLAP, text.length, said.length); count >= 2; count--) {
		if (sounds(text.slice(0, count).join(' ')).join(' ') !== said.slice(-count).join(' ')) continue;
		const left = text.slice(count).join(' ');
		return left ? [{ ...first, text: left }, ...rest] : rest;
	}
	return heard;
}

/** Spoken words as Markdown that says them literally. */
export function plainMarkdown(text: string): string {
	return text.replace(/[\\`*[\]<]/g, '\\$&').replace(/^(\d{1,9})([.)])(?=\s)/, '$1\\$2').replace(/^([#>+-])/, '\\$1');
}
