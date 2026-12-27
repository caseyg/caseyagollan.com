import { getAllPosts } from '$lib/posts';
import type { Facets } from '$lib/posts-filter';
import { postIndex } from '$lib/server/post-index';
import { slopIndex } from '$lib/server/slop';
import { withPreAi } from '$lib/slop';
import type { PageServerLoad } from './$types';

/** Pre-AI lines drawn into the prerendered page; the rest come from /posts/index-data.json in the browser. */
const FIRST = 60;

export const load: PageServerLoad = async () => {
	const posts = await getAllPosts();
	const stated = slopIndex(posts);
	const pre = withPreAi(stated, postIndex(posts)).filter((item) => item.level === 'pre');
	return { stated, first: pre.slice(0, FIRST), preTotal: pre.length, postsMenuSelection: {} as Partial<Facets> };
};
