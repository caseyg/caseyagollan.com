import { parseImageSize, type ImageSize } from '../image-size';

const known = new Map<string, Promise<ImageSize | undefined>>();

/**
 * A picture's size, read from the start of its file while the site is built, so a card can be laid
 * out for the picture's shape before the picture arrives. Each address is asked once; a picture that
 * can't be reached has no size, and the page measures it in the browser instead.
 */
export function measureImage(url: string, fetcher: typeof fetch = fetch): Promise<ImageSize | undefined> {
	if (!/^https?:\/\//.test(url)) return Promise.resolve(undefined);
	let size = known.get(url);
	if (!size) {
		size = (async () => {
			try {
				// A JPEG's size can sit after its embedded preview, so more than a few bytes are asked for.
				const response = await fetcher(url, { headers: { range: 'bytes=0-131071' }, signal: AbortSignal.timeout(8000) });
				if (!response.ok) return undefined;
				return parseImageSize(new Uint8Array(await response.arrayBuffer()));
			} catch {
				return undefined;
			}
		})();
		known.set(url, size);
	}
	return size;
}
