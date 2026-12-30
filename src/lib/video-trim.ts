/**
 * Trimming a video's start and end: how loud it is from moment to moment, where nobody is talking,
 * and what becomes of a post whose video got shorter. The cutting itself is `video-cut.ts`.
 */
import { clock, momentAddress } from './video-post';

/** The part of a video that is kept, in seconds. */
export interface Trim { start: number; end: number }
/** A stretch of a video with no talking in it, in seconds. */
export type Pause = Trim;

/** Moments a second the sound is measured at. */
export const RATE = 100;
/** The least that can be kept, in seconds. */
export const SHORTEST = 0.5;

export interface Sound {
	/** The loudest point of each moment, from 0 to 1 of the loudest in the video. */
	peaks: Float32Array;
	pauses: Pause[];
}

/** The volume of each moment in decibels, above the rumble of rooms, wind and hands, which can be louder than the words. */
function volumes(samples: Float32Array, rate: number): Float32Array {
	const step = rate / RATE, found = new Float32Array(Math.ceil(samples.length / step)), counts = new Uint32Array(found.length);
	// Two high-pass filters in a row at 200 Hz, below which a voice has nothing it lacks above.
	const turn = (2 * Math.PI * 200) / rate, slope = Math.sin(turn) / Math.SQRT2, cos = Math.cos(turn);
	const b = (1 + cos) / 2 / (1 + slope), a1 = (-2 * cos) / (1 + slope), a2 = (1 - slope) / (1 + slope);
	let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
	for (let at = 0; at < samples.length; at++) {
		const x = samples[at];
		const y = b * (x - 2 * x1 + x2) - a1 * y1 - a2 * y2;
		const z = b * (y - 2 * y1 + y2) - a1 * z1 - a2 * z2;
		x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z;
		const moment = Math.floor(at / step);
		found[moment] += z * z;
		counts[moment]++;
	}
	return found.map((sum, moment) => 10 * Math.log10(sum / counts[moment] + 1e-9));
}

/** Talking stops and starts softly, so its edges reach this far past where it is heard. */
const SOFT = 0.12;
/** How long the soft start or end of a word can be. */
const FADE = 0.3;
/** Shorter gaps are between the sounds of a word. */
const BREATH = 0.25;
/** Shorter sounds standing alone are taps and clicks. */
const CLICK = 0.12;

/** Where nobody is talking. A video with no sound to tell apart is one long pause. */
export function findPauses(samples: Float32Array, rate: number): Pause[] {
	const volume = volumes(samples, rate), length = samples.length / rate;
	if (!volume.length) return [];
	const sorted = Float32Array.from(volume).sort();
	const quiet = sorted[Math.floor(sorted.length * 0.1)], loud = sorted[Math.floor(sorted.length * 0.95)];
	if (loud - quiet < 6) return [{ start: 0, end: length }];
	const range = loud - quiet, spoken = quiet + range * 0.6, soft = quiet + Math.max(4, range * 0.3);

	// Words have loud parts, which rustling doesn't; their soft ends are close by.
	const reach = FADE * RATE, heard = new Uint8Array(volume.length);
	for (let at = 0; at < volume.length; at++) {
		// Loud for a while, not for one crackle.
		const near = volume.subarray(Math.max(0, at - 3), at + 4);
		if (volume[at] < spoken || near.reduce((sum, one) => sum + one, 0) / near.length < spoken) continue;
		heard[at] = 1;
		for (const way of [-1, 1]) for (let by = 1; by <= reach && volume[at + way * by] >= soft; by++) heard[at + way * by] = 1;
	}
	const talking: Trim[] = [];
	for (let at = 0; at < heard.length; at++) {
		if (!heard[at]) continue;
		const last = talking.at(-1), start = at / RATE, end = (at + 1) / RATE;
		if (last && start - last.end < BREATH) last.end = end;
		else talking.push({ start, end });
	}
	const pauses: Pause[] = [];
	let from = 0;
	for (const { start, end } of talking) {
		if (end - start < CLICK) continue;
		if (start - SOFT > from) pauses.push({ start: from, end: start - SOFT });
		from = end + SOFT;
	}
	if (from < length) pauses.push({ start: from, end: length });
	return pauses;
}

/** What the trimmer shows of a video's sound, from its samples. */
export function readSound(samples: Float32Array, rate: number): Sound {
	const step = rate / RATE, peaks = new Float32Array(Math.ceil(samples.length / step));
	let most = 0;
	for (let at = 0; at < samples.length; at++) {
		const moment = Math.floor(at / step), loud = Math.abs(samples[at]);
		if (loud > peaks[moment]) peaks[moment] = loud;
		if (loud > most) most = loud;
	}
	if (most) for (let moment = 0; moment < peaks.length; moment++) peaks[moment] /= most;
	return { peaks, pauses: findPauses(samples, rate) };
}

/**
 * The nearest place to a time where a cut goes through no words. Told which way it is moving, a cut
 * at the edge of one pause goes on to the next.
 */
export function betweenWords(time: number, pauses: Pause[], way?: 1 | -1): number {
	let best = time, off = Infinity;
	for (const { start, end } of pauses) {
		const near = Math.min(end, Math.max(start, time));
		if ((way === 1 && near < time) || (way === -1 && near > time)) continue;
		if (Math.abs(near - time) < off) { best = near; off = Math.abs(near - time); }
	}
	return best;
}

/** From just before the first words to just after the last; the whole video when nobody talks. */
export function aroundTalking(pauses: Pause[], length: number): Trim {
	const first = pauses[0], last = pauses.at(-1);
	if (!first || (first.start <= 0 && first.end >= length)) return { start: 0, end: length };
	const start = first.start <= 0 ? Math.max(0, first.end - 0.2) : 0;
	// The sound may stop a moment before the picture.
	const end = last && last.end >= length - 0.2 ? Math.min(length, last.start + 0.4) : length;
	return end - start < SHORTEST ? { start: 0, end: length } : { start, end };
}

/** Whether a trim leaves the video as it is. */
export const isAll = ({ start, end }: Trim, length: number) => start < 0.02 && end > length - 0.02;

/** A cut's place, exactly: `1:03.42`. */
export function exactClock(seconds: number): string {
	const hundredths = Math.max(0, Math.round(seconds * 100));
	return `${clock(Math.floor(hundredths / 100))}.${String(hundredths % 100).padStart(2, '0')}`;
}

const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * A post with one of its videos in another's place. Its links to moments keep to the same picture,
 * `later` seconds further on in the new one, as does the time each is labelled with.
 */
export function replaceVideo(markdown: string, from: string, to: string, later: number, length: number): string {
	const address = escaped(from), at = (seconds: string) => Math.min(length, Math.max(0, Number(seconds) + later));
	const label = (text: string, seconds: string) => (text === clock(Number(seconds)) ? clock(at(seconds)) : text);
	return markdown
		.replace(new RegExp(`\\[([^\\]\\n]*)\\]\\(${address}#t=(\\d+(?:\\.\\d+)?)\\)`, 'g'), (_, text: string, seconds: string) => `[${label(text, seconds)}](${momentAddress(to, at(seconds))})`)
		.replace(new RegExp(`href="${address}#t=(\\d+(?:\\.\\d+)?)"([^>]*)>([^<]*)<`, 'g'), (_, seconds: string, rest: string, text: string) => `href="${momentAddress(to, at(seconds))}"${rest}>${label(text, seconds)}<`)
		.replace(new RegExp(`${address}#t=(\\d+(?:\\.\\d+)?)`, 'g'), (_, seconds: string) => momentAddress(to, at(seconds)))
		.replaceAll(from, to);
}

const cuts = new Map<string, { src: string; trim: Trim }>();
/** The video this one was trimmed from while the page has been open, and where, so its ends can be changed or brought back. */
export const trimmedFrom = (src: string) => cuts.get(src);
export const rememberTrim = (src: string, from: { src: string; trim: Trim }) => void cuts.set(src, from);

const files = new Map<string, File>();
/** The file behind an address uploaded from this page, so trimming doesn't fetch it again. */
export const uploadedFile = (src: string) => files.get(src);
export const rememberUpload = (src: string, file: File) => void files.set(src, file);
