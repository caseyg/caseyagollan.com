import { getPostsByDay, type Post } from '$lib/posts';
import type { Facets } from '$lib/posts-filter';
import { PAGE_SIZE } from './list-pages';
import { getFeedEntries } from './posts-feed';
import { getPostsBrowse } from './posts-browse';
import { error } from '@sveltejs/kit';

export function pageNumber(pageParam: string, totalPages: number): number {
	const page = Number(pageParam);
	if (!/^[1-9]\d*$/.test(pageParam) || !Number.isSafeInteger(page) || page > totalPages) {
		error(404, 'Page not found');
	}
	return page;
}

/** Group a page of feed entries under day headers, newest day first. */
export function postsByDayArray(posts: Post[]): [string, Post[]][] {
	return Array.from(getPostsByDay(posts).entries()).sort((a, b) => b[0].localeCompare(a[0]));
}

export async function loadPostsPage(pageParam = '1') {
	const posts = await getFeedEntries();
	const totalPages = Math.max(1, Math.ceil(posts.length / PAGE_SIZE));
	const page = pageNumber(pageParam, totalPages);

	return {
		postsByDay: postsByDayArray(posts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)),
		totalPosts: posts.length,
		page,
		totalPages,
		postsMenuSelection: {} as Partial<Facets>,
		facets: { types: [], tags: [], years: [] } as Facets,
		// Only the first page opens with the tiles.
		browse: page === 1 ? await getPostsBrowse() : undefined,
		filterLabels: [] as string[]
	};
}
