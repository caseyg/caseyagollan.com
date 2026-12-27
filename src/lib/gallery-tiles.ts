import type { GalleryItem } from './media-gallery';

/** Tiles already fetched in this tab, by their address, so coming back to a gallery finds them there. */
const fetched = new Map<string, GalleryItem[]>();

/** A `MediaWall`'s `load`, from the address of each page of its tiles. */
export function tileLoader(path: (page: number) => string): (page: number) => GalleryItem[] | Promise<GalleryItem[]> {
	return (page) => {
		const from = path(page);
		const had = fetched.get(from);
		if (had) return had;
		return fetch(from).then(async (response) => {
			if (!response.ok) throw new Error(`${from} returned ${response.status}`);
			const items = (await response.json()) as GalleryItem[];
			fetched.set(from, items);
			return items;
		});
	};
}
