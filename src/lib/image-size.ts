/** A picture's size in pixels. */
export interface ImageSize {
	width: number;
	height: number;
}

/** How a picture is set beside words: `wide` ones go above them at full width, `tall` and `square` ones beside them. */
export type ImageShape = 'wide' | 'square' | 'tall';

/** Width over height from which a picture counts as wide: a little wider than 4:3. */
export const WIDE_FROM = 1.4;
/** Width over height under which a picture counts as tall. */
export const TALL_UNDER = 0.85;

/** The shape of a picture of this size, or undefined when the size isn't known. */
export function imageShape(size: Partial<ImageSize> | undefined): ImageShape | undefined {
	if (!size?.width || !size.height || size.width <= 0 || size.height <= 0) return undefined;
	const ratio = size.width / size.height;
	return ratio >= WIDE_FROM ? 'wide' : ratio < TALL_UNDER ? 'tall' : 'square';
}

const ascii = (bytes: Uint8Array, at: number, length: number) => String.fromCharCode(...bytes.subarray(at, at + length));

/** The size a PNG, GIF, JPEG or WebP file states in its first bytes, or undefined when they don't say. */
export function parseImageSize(bytes: Uint8Array): ImageSize | undefined {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const sized = (width: number, height: number) => (width > 0 && height > 0 ? { width, height } : undefined);
	if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && ascii(bytes, 12, 4) === 'IHDR') return sized(view.getUint32(16), view.getUint32(20));
	if (bytes.length >= 10 && ascii(bytes, 0, 3) === 'GIF') return sized(view.getUint16(6, true), view.getUint16(8, true));
	if (bytes.length >= 30 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
		const kind = ascii(bytes, 12, 4);
		if (kind === 'VP8X') return sized(1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16)), 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16)));
		if (kind === 'VP8 ') return sized(view.getUint16(26, true) & 0x3fff, view.getUint16(28, true) & 0x3fff);
		if (kind === 'VP8L') {
			const bits = view.getUint32(21, true);
			return sized(1 + (bits & 0x3fff), 1 + ((bits >>> 14) & 0x3fff));
		}
		return undefined;
	}
	if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
		// JPEG: walk the segments to the frame header, which holds the size.
		let at = 2;
		while (at + 9 < bytes.length) {
			if (bytes[at] !== 0xff) return undefined;
			const marker = bytes[at + 1];
			if (marker === 0xff) { at += 1; continue; }
			if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) return sized(view.getUint16(at + 7), view.getUint16(at + 5));
			at += 2 + view.getUint16(at + 2);
		}
	}
	return undefined;
}

/**
 * The size a video's picture is shown at, read from an MP4 or QuickTime `moov` box: the first track
 * with a width and height, turned a quarter when its matrix says it is shown on its side.
 */
export function parseVideoSize(moov: Uint8Array): ImageSize | undefined {
	const view = new DataView(moov.buffer, moov.byteOffset, moov.byteLength);
	for (let at = moov.indexOf(0x74); at >= 4 && at + 4 <= moov.length; at = moov.indexOf(0x74, at + 1)) {
		if (ascii(moov, at, 4) !== 'tkhd') continue;
		const box = at - 4;
		const version = moov[at + 4];
		const matrix = box + (version === 1 ? 60 : 48);
		const size = box + (version === 1 ? 96 : 84);
		if (size + 8 > moov.length) return undefined;
		const width = Math.round(view.getUint32(size) / 65536);
		const height = Math.round(view.getUint32(size + 4) / 65536);
		if (!width || !height) continue;
		const sideways = view.getInt32(matrix) === 0 && view.getInt32(matrix + 4) !== 0;
		return sideways ? { width: height, height: width } : { width, height };
	}
	return undefined;
}
