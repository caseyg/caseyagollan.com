import { dev } from '$app/environment';
import { GALLERY_PAGE, galleryPlan, type GalleryItem, type GalleryPlan } from '$lib/media-gallery';
import { matchesFacets, normalizeFacets, type Facets } from '$lib/posts-filter';
import { getPostPermalink, type Post } from '$lib/posts-types';
import { feedSource } from './feed-source';
import { getFeedEntries, indexFacetEntries } from './posts-feed';

/** A photo post as a tile, and its place in the feed, by which the feed's index says what it is filed under. */
export interface PhotoEntry extends GalleryItem {
	at: number;
}

/** The feed's photo posts, one tile each, newest first. */
export const photoEntries = (entries: Post[]): PhotoEntry[] =>
	entries.flatMap((post, at) => {
		if (post.type !== 'photo' || !post.photo?.length) return [];
		const { url: src, alt, width, height } = post.photo[0];
		return [{ at, src, alt, width, height, count: post.photo.length, href: getPostPermalink(post), date: post.date.slice(0, 10) }];
	});

/** Whether a selection shows as a wall of photos: photos alone. */
export const isPhotoWall = ({ types }: Partial<Facets>): boolean => types?.length === 1 && types[0] === 'photo';

let deployed: Promise<PhotoEntry[]> | undefined;

/** The photos a selection shows, read from the built files, never the posts. */
export async function photosShown(platform: Readonly<App.Platform> | undefined, origin: string, selection: Partial<Facets>): Promise<GalleryItem[]> {
	const assets = (platform?.env as { ASSETS?: Fetcher } | undefined)?.ASSETS;
	let photos: PhotoEntry[];
	if (dev || !assets) photos = photoEntries(await getFeedEntries());
	else {
		deployed ??= assets.fetch(new URL('/posts/feed-data/photos.json', origin)).then((response) => {
			if (!response.ok) throw new Error(`Photos returned ${response.status}`);
			return response.json() as Promise<PhotoEntry[]>;
		});
		photos = await deployed.catch((cause) => {
			deployed = undefined;
			throw cause;
		});
	}
	const facets = normalizeFacets(selection);
	const index = indexFacetEntries(await feedSource(platform, origin).index());
	return photos.filter(({ at }) => matchesFacets(index[at], facets)).map(({ at: _, ...item }) => item);
}

export interface PhotoWall extends GalleryPlan {
	items: GalleryItem[];
}

/** What a page needs to draw a wall of photos: the plan of all of it, and one page of tiles. */
export const photoWall = (photos: GalleryItem[], page = 1): PhotoWall => ({ ...galleryPlan(photos), items: photos.slice((page - 1) * GALLERY_PAGE, page * GALLERY_PAGE) });
