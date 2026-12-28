/**
 * The sizes of pictures and videos this browser has shown in an editor, by address. Markdown has
 * no way to say how big a picture is, so an editor that has drawn one before holds its room the
 * next time, before it loads: when a draft is opened again, and when an upload's own copy gives
 * way to the one on the site.
 */
import type { ImageSize } from './image-size';

const KEY = 'media-sizes';
const MOST = 300;
let sizes: Map<string, ImageSize> | undefined;

function known(): Map<string, ImageSize> {
	if (sizes) return sizes;
	try {
		const stored: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		sizes = new Map(Array.isArray(stored) ? stored.filter(one => Array.isArray(one) && typeof one[0] === 'string' && one[1] > 0 && one[2] > 0).map(([src, width, height]) => [src, { width, height }]) : []);
	} catch { sizes = new Map(); }
	return sizes;
}

/** Fragments name a moment, not another file. */
const file = (src: string) => src.split('#')[0];

export const mediaSize = (src: string): ImageSize | undefined => known().get(file(src));

export function rememberMediaSize(src: string, { width, height }: ImageSize): void {
	if (!(width > 0 && height > 0)) return;
	const all = known(), name = file(src), before = all.get(name);
	if (before?.width === width && before.height === height) return;
	all.delete(name);
	all.set(name, { width, height });
	while (all.size > MOST) all.delete(all.keys().next().value!);
	// This browser's own copies are gone with the page.
	try { localStorage.setItem(KEY, JSON.stringify([...all].filter(([src]) => !/^(blob|data):/.test(src)).map(([src, size]) => [src, size.width, size.height]))); } catch { /* Private browsing, or full. */ }
}
