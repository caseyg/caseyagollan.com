import { getAllPosts, rollupIndexPosts, type Post } from '$lib/posts';
import { TAG_TREE } from '$lib/data/tag-tree';
import { seriesTagKeys } from '$lib/server/tag-outline';
import type { PostsBrowse } from '$lib/posts-browse';
import { getPostsBrowse } from './posts-browse';
import { entryFacets, FEED_CHUNK_SIZE, postTags, type FacetEntry, type PostType } from '$lib/posts-filter';

/** The prerendered summary the filtered feed reads instead of parsing every post at request time. */
export interface FeedIndex {
	/** Types, lower-case tags and year of each feed entry, in feed order (newest first). */
	entries: PostType[][];
	tags: string[][];
	years: string[];
	/** Each entry's local day within its year, as `MM-DD`, so a list of posts can be laid out by date without them. */
	days: string[];
	/** Changes when the entries do, so a post is never asked for by its place in another version of the feed. */
	version: string;
	/** 1 where the entry is Casey's own (`entryOwn`), for the feed's "by Casey". */
	own?: number[];
	/** What the tiles at the top of /posts draw, for the feed rendered on request. */
	browse?: PostsBrowse;
	/** Each tag as it is written, by its lower-case form. */
	tagNames: Record<string, string>;
	/** Lower-case tags kept out of the Posts menu (the tag tree's `hidden`). */
	hiddenTags?: string[];
	/** Lower-case tags whose outline holds posts or drafts, in Casey's order: the Posts menu's Series group. */
	seriesTags?: string[];
	chunkSize: number;
}

const rolled = new WeakMap<Post[], Post[]>();

/** The main feed's entries, newest day first by each post's own local day, the one it is listed under. Prerendering reuses one parsed list, so memoise the rollup per list. */
export async function getFeedEntries(): Promise<Post[]> {
	const posts = await getAllPosts();
	let entries = rolled.get(posts);
	if (!entries) {
		entries = rollupIndexPosts(posts).toSorted((a, b) => (a.date.slice(0, 10) < b.date.slice(0, 10) ? 1 : a.date.slice(0, 10) > b.date.slice(0, 10) ? -1 : 0));
		rolled.set(posts, entries);
	}
	return entries;
}

/** A short name for exactly these entries in this order. */
function feedVersion(entries: Post[]): string {
	let hash = 0x811c9dc5;
	for (const { date, slug } of entries) for (const char of `${date} ${slug}\n`) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
	return (hash >>> 0).toString(36);
}

const indexes = new WeakMap<Post[], FeedIndex>();

export function buildFeedIndex(entries: Post[]): FeedIndex {
	let index = indexes.get(entries);
	if (!index) {
		const facets = entries.map(entryFacets);
		const tagNames: Record<string, string> = {};
		for (const post of entries) for (const tag of postTags(post)) tagNames[tag.toLowerCase()] ??= tag;
		index = {
			entries: facets.map((entry) => entry.types),
			tags: facets.map((entry) => entry.tags),
			years: facets.map((entry) => entry.year),
			days: entries.map((post) => post.date.slice(5, 10)),
			version: feedVersion(entries),
			own: facets.map((entry) => (entry.own ? 1 : 0)),
			tagNames,
			hiddenTags: TAG_TREE.hidden,
			seriesTags: seriesTagKeys(),
			chunkSize: FEED_CHUNK_SIZE
		};
		indexes.set(entries, index);
	}
	return index;
}

export function indexFacetEntries(index: FeedIndex): FacetEntry[] {
	return index.entries.map((types, i) => ({ types, tags: index.tags[i], year: index.years[i], own: !!index.own?.[i] }));
}

/** The whole file the filtered feed and the Posts menu read: the index and the tiles' numbers. */
export async function feedIndex(): Promise<FeedIndex> {
	return { ...buildFeedIndex(await getFeedEntries()), browse: await getPostsBrowse() };
}

export function feedChunkCount(entries: { length: number }): number {
	return Math.ceil(entries.length / FEED_CHUNK_SIZE);
}

export function feedChunk(entries: Post[], chunk: number): Post[] {
	return entries.slice(chunk * FEED_CHUNK_SIZE, (chunk + 1) * FEED_CHUNK_SIZE);
}
