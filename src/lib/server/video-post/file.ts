import { parseVideoSize, type ImageSize } from '../../image-size';

/** What the server reads of a video file itself: its `moov` box, which says how long it is and what tracks it has. */

/** The largest `moov` box read: two hours' index of frames runs to about ten megabytes. */
const MOOV_LIMIT = 24 * 1024 * 1024;

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

/** Finds the `moov` box by walking the file's top-level boxes, reading only their headers. */
export async function readMoov(read: (offset: number, length: number) => Promise<Uint8Array | undefined>): Promise<Uint8Array | undefined> {
	let at = 0;
	for (let step = 0; step < 12; step++) {
		const head = await read(at, 16);
		if (!head || head.length < 8) return undefined;
		const view = new DataView(head.buffer, head.byteOffset, head.byteLength);
		let size = view.getUint32(0);
		if (size === 1 && head.length >= 16) size = Number(view.getBigUint64(8));
		if (size < 8) return undefined;
		if (ascii(head, 4, 4) === 'moov') return size > MOOV_LIMIT ? undefined : read(at, size);
		at += size;
	}
	return undefined;
}

/** Every place a box of this type begins its contents. */
function* boxes(bytes: Uint8Array, type: string): Generator<number> {
	const first = type.charCodeAt(0);
	for (let at = bytes.indexOf(first); at >= 4 && at + 4 <= bytes.length; at = bytes.indexOf(first, at + 1)) if (ascii(bytes, at, 4) === type) yield at + 4;
}

/** A video's length in seconds, whether it has a track of sound, and the size it is shown at, from its `moov` box. */
export function videoFacts(moov: Uint8Array): { duration: number; sound: boolean; size?: ImageSize } | undefined {
	const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
	for (const at of boxes(moov, 'mvhd')) {
		const long = moov[at] === 1;
		if (at + (long ? 32 : 20) > moov.length) return undefined;
		const scale = view.getUint32(at + (long ? 20 : 12));
		const length = long ? Number(view.getBigUint64(at + 24)) : view.getUint32(at + 16);
		if (!scale || !length) return undefined;
		// A track's handler box names what it carries, after its version and a second type.
		const sound = [...boxes(moov, 'hdlr')].some((handler) => ascii(moov, handler + 8, 4) === 'soun');
		const size = parseVideoSize(moov);
		return { duration: length / scale, sound, ...(size ? { size } : {}) };
	}
	return undefined;
}
