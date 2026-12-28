import { parseImageSize, parseVideoSize, type ImageSize } from '../image-size';
import { embeddedVideo, playerAddress, videoKey, type VideoCopy } from '../embedded-video';
import { isVideoAddress } from '../markdown-figure';
import TIMELINES from '../data/timelens.json';
import COPIES from '../data/video-copies.json';

const known = new Map<string, Promise<ImageSize | undefined>>();

/**
 * A picture's size, read from the start of its file while the site is built, so a card can be laid
 * out for the picture's shape before the picture arrives. Each address is asked once; a picture that
 * can't be reached has no size, and the page measures it in the browser instead.
 */
export function measureImage(url: string, fetcher: typeof fetch = fetch): Promise<ImageSize | undefined> {
	return remembered(url, async () => {
		// A JPEG's size can sit after its embedded preview, so more than a few bytes are asked for.
		const bytes = await range(url, 0, 131071, fetcher);
		return bytes && parseImageSize(bytes);
	});
}

/** A video's size, read from its `moov` box, which a phone's recording keeps after the frames. */
export function measureVideo(url: string, fetcher: typeof fetch = fetch): Promise<ImageSize | undefined> {
	return remembered(url, async () => {
		let at = 0;
		// The top-level boxes are walked by their headers until the `moov` one, a few small reads at most.
		for (let step = 0; step < 12; step++) {
			const head = await range(url, at, at + 15, fetcher);
			if (!head || head.length < 8) return undefined;
			const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
			let size = view.getUint32(0);
			const type = String.fromCharCode(...head.subarray(4, 8));
			if (size === 1 && head.length >= 16) size = Number(view.getBigUint64(8));
			if (type === 'moov') {
				if (size < 8 || size > MOOV_LIMIT) return undefined;
				const moov = await range(url, at, at + size - 1, fetcher);
				return moov && parseVideoSize(moov);
			}
			if (size < 8) return undefined;
			at += size;
		}
		return undefined;
	});
}

/** What the build finds out about a picture or a video: its size, and a video's Timelens files. */
export type MediaMeasure = Partial<ImageSize> & { timeline?: string; copy?: string; title?: string };

/** A picture's or a video's size, by what its address names, and the name of a video's Timelens files (`utils/build-timelens.ts`) when it has them. For a YouTube or Vimeo player's address, the site's own copy of the video if it serves one, else the timeline to go under the player. */
export async function measureMedia(url: string, fetcher: typeof fetch = fetch): Promise<MediaMeasure | undefined> {
	const embedded = embeddedVideo(url);
	if (embedded) {
		const kept = (COPIES as Record<string, VideoCopy>)[videoKey(embedded)];
		const timeline = (TIMELINES as Record<string, string>)[playerAddress(embedded)];
		if (!kept) return timeline ? { timeline } : undefined;
		return { ...(await measureMedia(kept.src, fetcher)), copy: kept.src, title: kept.title };
	}
	if (!isVideoAddress(url)) return measureImage(url, fetcher);
	const timeline = (TIMELINES as Record<string, string>)[url];
	const size = await measureVideo(url, fetcher);
	return timeline ? { ...size, timeline } : size;
}

/** The largest `moov` box read: a long video's index of frames runs to a few megabytes. */
const MOOV_LIMIT = 8 * 1024 * 1024;

function remembered(url: string, read: () => Promise<ImageSize | undefined>): Promise<ImageSize | undefined> {
	if (!/^https?:\/\//.test(url)) return Promise.resolve(undefined);
	let size = known.get(url);
	if (!size) {
		size = read().catch(() => undefined);
		known.set(url, size);
	}
	return size;
}

async function range(url: string, from: number, to: number, fetcher: typeof fetch): Promise<Uint8Array | undefined> {
	const response = await fetcher(url, { headers: { range: `bytes=${from}-${to}` }, signal: AbortSignal.timeout(8000) });
	if (!response.ok) return undefined;
	// A server that ignores the range sends the whole file from its start, which is only right from 0.
	if (response.status !== 206 && from > 0) {
		await response.body?.cancel();
		return undefined;
	}
	// Read no further than asked, even from a server that sends the whole file.
	const want = to - from + 1;
	const reader = response.body?.getReader();
	if (!reader) return undefined;
	const bytes = new Uint8Array(want);
	let filled = 0;
	while (filled < want) {
		const { done, value } = await reader.read();
		if (done) break;
		bytes.set(value.subarray(0, want - filled), filled);
		filled += Math.min(value.length, want - filled);
	}
	await reader.cancel().catch(() => {});
	return bytes.subarray(0, filled);
}
