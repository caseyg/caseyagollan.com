import { dev } from '$app/environment';
import { error, redirect } from '@sveltejs/kit';
import { getAllPosts } from '$lib/posts';
import { MEDIA_LABELS, mediaHref, type GalleryItem, type MediaKind } from '$lib/media-gallery';
import type { Facets } from '$lib/posts-filter';
import { PHOTO_PAGE_SIZE } from '$lib/server/list-pages';
import { mediaGalleries } from '$lib/server/media-gallery';
import { pageNumber } from '$lib/server/posts-page';
import type { PageServerLoad } from './$types';

// Rendered on request from prerendered data, as /posts/filter is: whose and which page are in the query.
export const prerender = false;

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

export const load: PageServerLoad = async ({ params, url, platform }) => {
	const kind = params.kind as MediaKind;
	const own = url.searchParams.get('by')?.toLowerCase() === 'casey';
	const pageParam = url.searchParams.get('page') ?? '1';

	// Each view has one address.
	const canonical = mediaHref(kind, own, /^[1-9]\d*$/.test(pageParam) ? Number(pageParam) : 1);
	if (new URL(canonical, url).search !== url.search) redirect(307, canonical);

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
	const page = pageNumber(pageParam, totalPages);
	return {
		postsMenuSelection: {} as Partial<Facets>,
		kind,
		title: MEDIA_LABELS[kind],
		own,
		items: items.slice((page - 1) * PHOTO_PAGE_SIZE, page * PHOTO_PAGE_SIZE),
		total: items.length,
		page,
		totalPages
	};
};
