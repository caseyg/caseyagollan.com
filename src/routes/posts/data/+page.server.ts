import type { Facets } from '$lib/posts-filter';
import { getAllPosts } from '$lib/posts';
import { withoutPeople } from '$lib/post-stats';
import { statsData } from '$lib/server/post-stats';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({
	postsMenuSelection: {} as Partial<Facets>,
	// Whose posts the likes, reposts and replies answer is left out: the owner's browser asks for it.
	stats: withoutPeople(statsData(await getAllPosts())),
	built: new Date().toISOString()
});
