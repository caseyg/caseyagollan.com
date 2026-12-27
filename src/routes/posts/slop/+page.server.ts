import { getAllPosts } from '$lib/posts';
import type { Facets } from '$lib/posts-filter';
import { slopIndex } from '$lib/server/slop';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => ({ items: slopIndex(await getAllPosts()), postsMenuSelection: {} as Partial<Facets> });
