import { dev } from '$app/environment';
import { error } from '@sveltejs/kit';
import { getAllPosts } from '$lib/posts';
import { GALLERY_PAGE, galleryPlan, type GalleryItem, type GalleryPlan, type MediaKind } from '$lib/media-gallery';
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
	page: number;
	totalPages: number;
}

async function readGallery({ url, platform }: Asked, kind: MediaKind, own: boolean): Promise<GalleryItem[]> {
	const assets = (platform?.env as { ASSETS?: Fetcher } | undefined)?.ASSETS;
	try {
		const all = !dev && assets ? await readDeployed(assets, url.origin, kind) : mediaGalleries(await getAllPosts())[kind];
		return own ? all.filter((item) => item.own) : all;
	} catch (cause) {
		console.error('Could not read media data', cause);
		error(503, 'Images and videos temporarily unavailable. Please try again shortly.');
	}
}

function pageOf(items: GalleryItem[], param: string): MediaPage {
	const totalPages = Math.max(1, Math.ceil(items.length / GALLERY_PAGE));
	const page = pageNumber(param, totalPages);
	return { items: items.slice((page - 1) * GALLERY_PAGE, page * GALLERY_PAGE), total: items.length, page, totalPages };
}

interface Asked {
	url: URL;
	platform: Readonly<App.Platform> | undefined;
}

/** A page of a gallery, cut from the prerendered list. A page past the end is not found. */
export const mediaPage = async (event: Asked, kind: MediaKind, own: boolean, page: string): Promise<MediaPage> => pageOf(await readGallery(event, kind, own), page);

/** The same, with the plan of the whole gallery. */
export async function mediaPagePlanned(event: Asked, kind: MediaKind, own: boolean, page: string): Promise<MediaPage & GalleryPlan> {
	const items = await readGallery(event, kind, own);
	return { ...pageOf(items, page), ...galleryPlan(items) };
}
