import { dev } from '$app/environment';
import { error } from '@sveltejs/kit';
import { getAllPosts } from '$lib/posts';
import type { GalleryItem, MediaKind } from '$lib/media-gallery';
import { PHOTO_PAGE_SIZE } from './list-pages';
import { mediaGalleries } from './media-gallery';
import { pageNumber } from './posts-page';

const deployed = new Map<MediaKind, Promise<GalleryItem[]>>();

/** The deployed list. It only changes with a deploy, which starts a new isolate, so it is read once. */
function readDeployed(assets: Fetcher, origin: string, kind: MediaKind): Promise<GalleryItem[]> {
	let items = deployed.get(kind);
	if (!items) {
		items = assets.fetch(new URL(`/posts/media-data/${kind}.json`, origin)).then((response) => {
			if (!response.ok) throw new Error(`Media data for ${kind} returned ${response.status}`);
			return response.json() as Promise<GalleryItem[]>;
		});
		items.catch(() => deployed.delete(kind));
		deployed.set(kind, items);
	}
	return items;
}

export interface MediaPage {
	items: GalleryItem[];
	total: number;
	/** The last page `items` reaches. */
	page: number;
	totalPages: number;
	/** Every month the whole gallery has something in, as `YYYY-MM`, newest first. */
	months: string[];
}

/** The pages of a gallery from one to another, cut from the prerendered list. A page past the end is not found. */
export async function mediaPages({ url, platform }: { url: URL; platform: Readonly<App.Platform> | undefined }, kind: MediaKind, own: boolean, from: string, to = from): Promise<MediaPage> {
	const assets = (platform?.env as { ASSETS?: Fetcher } | undefined)?.ASSETS;
	let all: GalleryItem[];
	try {
		all = !dev && assets ? await readDeployed(assets, url.origin, kind) : mediaGalleries(await getAllPosts())[kind];
	} catch (cause) {
		console.error('Could not read media data', cause);
		error(503, 'Images and videos temporarily unavailable. Please try again shortly.');
	}
	const items = own ? all.filter((item) => item.own) : all;
	const totalPages = Math.max(1, Math.ceil(items.length / PHOTO_PAGE_SIZE));
	const first = pageNumber(from, totalPages);
	const page = pageNumber(to, totalPages);
	return { items: items.slice((first - 1) * PHOTO_PAGE_SIZE, page * PHOTO_PAGE_SIZE), total: items.length, page, totalPages, months: [...new Set(items.map((item) => item.date.slice(0, 7)))] };
}
