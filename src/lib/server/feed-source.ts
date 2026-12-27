import { dev } from '$app/environment';
import type { Post } from '$lib/posts';
import { feedChunk, feedIndex, getFeedEntries, type FeedIndex } from './posts-feed';

/** Where a page drawn on request reads the feed. */
export interface FeedSource {
	index(): Promise<FeedIndex>;
	chunk(chunk: number): Promise<Post[]>;
}

let deployedIndex: Promise<FeedIndex> | undefined;

/** Read the deployed static data: parsing every Markdown post per request costs too much CPU. */
function assetSource(assets: Fetcher, origin: string): FeedSource {
	const read = async <T>(path: string): Promise<T> => {
		const response = await assets.fetch(new URL(path, origin));
		if (!response.ok) throw new Error(`Feed data ${path} returned ${response.status}`);
		return response.json() as Promise<T>;
	};
	return {
		// Assets only change with a deploy, which starts a new isolate.
		index: () => (deployedIndex ??= read<FeedIndex>('/posts/feed-data/index.json').catch((cause) => {
			deployedIndex = undefined;
			throw cause;
		})),
		chunk: (chunk) => read<Post[]>(`/posts/feed-data/${chunk}.json`)
	};
}

/** Development has no fresh build output, so read the Markdown directly. */
const localSource: FeedSource = {
	index: () => feedIndex(),
	chunk: async (chunk) => feedChunk(await getFeedEntries(), chunk)
};

export function feedSource(platform: Readonly<App.Platform> | undefined, origin: string): FeedSource {
	const assets = (platform?.env as { ASSETS?: Fetcher } | undefined)?.ASSETS;
	return !dev && assets ? assetSource(assets, origin) : localSource;
}

/** The entries at these places in the feed, reading each chunk they are in once. */
export async function readEntries(source: FeedSource, chunkSize: number, places: number[]): Promise<Post[]> {
	const chunks = new Map<number, Promise<Post[]>>();
	for (const place of places) {
		const chunk = Math.floor(place / chunkSize);
		if (!chunks.has(chunk)) chunks.set(chunk, source.chunk(chunk));
	}
	const loaded = new Map(await Promise.all([...chunks].map(async ([number, posts]) => [number, await posts] as const)));
	return places.map((place) => loaded.get(Math.floor(place / chunkSize))![place % chunkSize]);
}
