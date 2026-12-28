import { dev } from '$app/environment';
import { GALLERY_PAGE, galleryPlan, wallName, type GalleryItem, type GalleryPlan, type WallType } from '$lib/media-gallery';
import { matchesFacets, normalizeFacets, type Facets } from '$lib/posts-filter';
import { getPostPermalink, type Post } from '$lib/posts-types';
import { feedSource } from './feed-source';
import { mediaGalleries } from './media-gallery';
import { getFeedEntries, indexFacetEntries } from './posts-feed';

/** A photo or video post as a tile, and its place in the feed, by which the feed's index says what it is filed under. */
export interface WallEntry extends GalleryItem {
	at: number;
}

function tile(post: Post, type: WallType): GalleryItem | undefined {
	if (type === 'video') {
		const videos = mediaGalleries([post]).videos;
		return videos.length ? { ...videos[0], count: videos.length } : undefined;
	}
	if (!post.photo?.length) return undefined;
	const { url: src, alt, width, height } = post.photo[0];
	return { src, alt, width, height, count: post.photo.length, href: getPostPermalink(post), date: post.date.slice(0, 10) };
}

/** The feed's photo or video posts, one tile each, newest first. */
export const wallEntries = (entries: Post[], type: WallType): WallEntry[] =>
	entries.flatMap((post, at) => {
		const one = post.type === type ? tile(post, type) : undefined;
		return one ? [{ at, ...one }] : [];
	});

const deployed = new Map<WallType, Promise<WallEntry[]>>();

function readDeployed(assets: Fetcher, origin: string, type: WallType): Promise<WallEntry[]> {
	let entries = deployed.get(type);
	if (!entries) {
		entries = assets.fetch(new URL(`/posts/feed-data/${wallName(type)}.json`, origin)).then((response) => {
			if (!response.ok) throw new Error(`Tiles of ${wallName(type)} returned ${response.status}`);
			return response.json() as Promise<WallEntry[]>;
		});
		entries.catch(() => deployed.delete(type));
		deployed.set(type, entries);
	}
	return entries;
}

/** The tiles a selection shows, read from the built files, never the posts. */
export async function wallShown(platform: Readonly<App.Platform> | undefined, origin: string, type: WallType, selection: Partial<Facets>): Promise<GalleryItem[]> {
	const assets = (platform?.env as { ASSETS?: Fetcher } | undefined)?.ASSETS;
	const entries = dev || !assets ? wallEntries(await getFeedEntries(), type) : await readDeployed(assets, origin, type);
	const facets = normalizeFacets(selection);
	const index = indexFacetEntries(await feedSource(platform, origin).index());
	return entries.filter(({ at }) => matchesFacets(index[at], facets)).map(({ at: _, ...item }) => item);
}

export interface PostWall extends GalleryPlan {
	items: GalleryItem[];
}

/** What a page needs to draw a wall of posts: the plan of all of it, and one page of tiles. */
export const postWall = (tiles: GalleryItem[], page = 1): PostWall => ({ ...galleryPlan(tiles), items: tiles.slice((page - 1) * GALLERY_PAGE, page * GALLERY_PAGE) });
