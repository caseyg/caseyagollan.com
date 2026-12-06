import type { Facets } from '$lib/posts-filter';
import { getAllPosts } from '$lib/posts';
import { statsData } from '$lib/server/post-stats';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	postsMenuSelection: {} as Partial<Facets>,
	stats: statsData(await getAllPosts()),
	built: new Date().toISOString()
});
