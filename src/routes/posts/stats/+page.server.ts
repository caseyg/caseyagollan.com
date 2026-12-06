import type { Facets } from '$lib/posts-filter';
import { getAllPosts } from '$lib/posts';
import { builtPeople } from '$lib/server/people-built';
import { statsData } from '$lib/server/post-stats';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async ({ fetch }) => ({
	postsMenuSelection: {} as Partial<Facets>,
	stats: statsData(await getAllPosts()),
	people: await builtPeople(fetch),
	built: new Date().toISOString()
});
