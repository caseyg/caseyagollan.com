import { isVideoAddress } from '../../src/lib/markdown-figure';

/** Frames in one row of the grid. */
export const GRID_COLUMNS = 10;

/** The video files a post's Markdown names, wherever it does: its text, its properties, or a post it saved. */
export function videoAddresses(markdown: string): string[] {
	const found = markdown.match(/https?:\/\/[^\s"'<>)\]\\]+/g) ?? [];
	// A file has a path: a site whose own name ends in .mov isn't one.
	return [...new Set(found)].filter((url) => isVideoAddress(url) && URL.canParse(url) && /\/[^/]+\.\w+$/.test(new URL(url).pathname) && !/^https?:\/\/bsky\.app\//.test(url));
}

/** A frame for each second, up to a hundred. */
export function thumbnailCount(duration: number): number {
	return Math.min(100, Math.max(1, Math.ceil(duration)));
}

/** `width,height` as ffprobe prints it. */
export function imageSize(printed: string): { width: number; height: number } {
	const [width, height] = printed.split(',').map(Number);
	return { width, height };
}

/** The WebVTT file Timelens writes: a cue for each frame, naming its place in the grid. */
export function timelensVtt({ duration, count, file, width, height }: { duration: number; count: number; file: string; width: number; height: number }): string {
	const cues = Array.from({ length: count }, (_, index) => {
		const x = (index % GRID_COLUMNS) * width;
		const y = Math.floor(index / GRID_COLUMNS) * height;
		return `${stamp((index * duration) / count)} --> ${stamp(((index + 1) * duration) / count)}\n${file}?xywh=${x},${y},${width},${height}\n`;
	});
	return `WEBVTT\n\n${cues.join('\n')}`;
}

function stamp(seconds: number): string {
	const ms = Math.round(seconds * 1000);
	const pad = (value: number, length = 2) => String(value).padStart(length, '0');
	return `${pad(Math.floor(ms / 3_600_000))}:${pad(Math.floor(ms / 60_000) % 60)}:${pad(Math.floor(ms / 1000) % 60)}.${pad(ms % 1000, 3)}`;
}
