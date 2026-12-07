import { getAllPosts } from '$lib/posts';
import type { Facets } from '$lib/posts-filter';
import { postIndex } from '$lib/server/post-index';
import type { PageServerLoad } from './$types';

/** Lines drawn into the prerendered page; the rest come from /posts/index-data.json in the browser. */
const FIRST = 100;

export const load: PageServerLoad = async () => {
	const items = postIndex(await getAllPosts());
	return { first: items.slice(0, FIRST), total: items.length, postsMenuSelection: {} as Partial<Facets> };
};
