/**
 * Turning a video into a post: what the composer and the server's job (`src/lib/server/video-post/`)
 * both know. The job writes the video's words and captioned pictures into the open draft on the
 * drafts hub, and each picture's caption links to its moment in the video.
 */
import type { ImageSize } from './image-size';
import { isImageLine, parseImage } from './markdown-figure';

/** A picture the job is to put under a paragraph, whose room the editor holds until it comes. */
export interface AwaitedPicture {
	/** The second of the video it is taken at, which its caption links to. */
	at: number;
	/** How the paragraph it goes under begins (`opening`); empty for a video with no words. */
	after: string;
	/** `none`: it was left out, or could not be made. */
	state: 'waiting' | 'added' | 'none';
}
/** The pictures a post is getting, and the shape they all share: the video's. */
export interface AwaitedPictures {
	shape: ImageSize;
	list: AwaitedPicture[];
	/** They go beside their paragraphs instead of under them (`src/lib/video-layout.ts`). */
	beside?: boolean;
}

const OPENING = 80;
/** How a paragraph begins, which is how the editor finds it. */
export const opening = (text: string) => text.replace(/\s+/g, ' ').trim().slice(0, OPENING);

/** A caption a model is writing: its words so far, for the picture of a moment. */
export interface AwaitedCaption { at: number; text: string; /** The model, as an authorship mark names it. */ by: string }

/** How far the job has got, as the composer is told. */
export type VideoPostStatus = { video: string } & (
	| { state: 'starting' }
	/** Writing down what is said, in seconds of the video. */
	| { state: 'words'; done: number; of: number; /** Heard, but not a whole paragraph yet. */ heard?: string; pictures?: AwaitedPictures }
	/** Adding captioned pictures, by count. */
	| { state: 'pictures'; done: number; of: number; pictures?: AwaitedPictures }
	| { state: 'done' }
	| { state: 'stopped' }
	/** Stopped by itself; asking again carries on from where it was. */
	| { state: 'failed'; message: string }
);

/** What a page that watches a job is sent, a line of JSON each: how far it is, or a caption as it is being written. */
export type VideoPostNews = { status: VideoPostStatus | null } | { caption: AwaitedCaption };

export const isRunning = (status: VideoPostStatus | undefined) => !!status && ['starting', 'words', 'pictures'].includes(status.state);

/** A moment as a clock: 8 s is `0:08`, an hour and more `1:02:03`. */
export function clock(seconds: number): string {
	const whole = Math.max(0, Math.floor(seconds));
	const pad = (value: number) => String(value).padStart(2, '0');
	const hours = Math.floor(whole / 3600), minutes = Math.floor(whole / 60) % 60;
	return hours ? `${hours}:${pad(minutes)}:${pad(whole % 60)}` : `${minutes}:${pad(whole % 60)}`;
}

/** The address of a moment in a video, which browsers open there by themselves (a media fragment). */
export const momentAddress = (video: string, seconds: number) => `${video.split('#')[0]}#t=${Math.max(0, Math.floor(seconds))}`;

/** The video and the second an address names, if it names a moment. */
export function parseMoment(address: string): { video: string; seconds: number } | null {
	const match = address.match(/^([^#]+)#t=(\d+(?:\.\d+)?)$/);
	return match ? { video: match[1], seconds: Number(match[2]) } : null;
}

/** The formats the server can take pictures and sound from. */
const READABLE = /^https:\/\/[^?#]+\.(?:mp4|mov)$/i;

export interface PostVideo { url: string; name: string }

/** The uploaded videos of a post being written: those attached to it, then those in its Markdown. */
export function postVideos(attached: string[], markdown: string): PostVideo[] {
	const found = new Map<string, string>();
	for (const url of attached) if (READABLE.test(url)) found.set(url, '');
	for (const line of markdown.split('\n')) {
		if (!isImageLine(line)) continue;
		const video = parseImage(line);
		if (video && READABLE.test(video.src) && !found.has(video.src)) found.set(video.src, video.alt);
	}
	return [...found].map(([url, name]) => ({ url, name }));
}

/** Whether the post already links to moments in the video, as one made from it does. */
export const hasMoments = (markdown: string, video: string) => markdown.includes(`${video}#t=`);
