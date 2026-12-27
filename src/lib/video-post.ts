/**
 * Turning a video into a post: what the composer and the server's job (`src/lib/server/video-post/`)
 * both know. The job writes the video's words and captioned pictures into the open draft on the
 * drafts hub, and each picture's caption links to its moment in the video.
 */
import { isImageLine, parseImage } from './markdown-figure';

/** How far the job has got, as the composer is told. */
export type VideoPostStatus = { video: string } & (
	| { state: 'starting' }
	/** Writing down what is said, in seconds of the video. */
	| { state: 'words'; done: number; of: number }
	/** Adding captioned pictures, by count. */
	| { state: 'pictures'; done: number; of: number }
	| { state: 'done' }
	| { state: 'stopped' }
	/** Stopped by itself; asking again carries on from where it was. */
	| { state: 'failed'; message: string }
);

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
