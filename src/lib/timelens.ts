/** Timelens timelines (https://timelens.blinry.org) of the site's videos, made by `utils/build-timelens.ts`. */

/** One moment's small frame: from when to when, and where it is in which picture. */
export interface TimelensFrame {
	from: number;
	to: number;
	file: string;
	x: number;
	y: number;
	width: number;
	height: number;
}

export const timelensFile = (id: string, end: '.jpg' | '.vtt') => `/timelens/${id}${end}`;

const seconds = (stamp: string) => stamp.split(':').reduce((total, part) => total * 60 + Number(part), 0);

/** The frames a Timelens WebVTT file lists, in order. Anything else in it is passed over. */
export function parseTimelens(vtt: string): TimelensFrame[] {
	const cue = /((?:\d+:)?\d+:\d+\.\d+) --> ((?:\d+:)?\d+:\d+\.\d+)[^\n]*\r?\n([\w.-]+)[?#]xywh=(\d+),(\d+),(\d+),(\d+)/g;
	return [...vtt.matchAll(cue)].map(([, from, to, file, ...box]) => {
		const [x, y, width, height] = box.map(Number);
		return { from: seconds(from), to: seconds(to), file, x, y, width, height };
	});
}

const reading = new Map<string, Promise<TimelensFrame[]>>();

/** A video's frames, fetched once however many ask. A failed read is asked for again by the next. */
export function timelensFrames(id: string): Promise<TimelensFrame[]> {
	let frames = reading.get(id);
	if (!frames) {
		frames = fetch(timelensFile(id, '.vtt')).then(async (response) => {
			if (!response.ok) throw new Error(String(response.status));
			return parseTimelens(await response.text());
		});
		reading.set(id, frames);
		frames.catch(() => reading.delete(id));
	}
	return frames;
}

/** The frame showing at a moment; past the end, the last one. */
export function frameAt(frames: TimelensFrame[], time: number): TimelensFrame | undefined {
	return frames.find((frame) => time < frame.to) ?? frames.at(-1);
}

/** A moment as a player writes it: 0:07, 12:30, 1:02:03. */
export function clockTime(time: number): string {
	const whole = Math.max(0, Math.floor(time));
	const [h, m, s] = [Math.floor(whole / 3600), Math.floor(whole / 60) % 60, String(whole % 60).padStart(2, '0')];
	return h ? `${h}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
}
