import type { Facets } from '$lib/posts-filter';
import type { PageServerLoad } from './$types';
import { getAllPosts } from '$lib/posts';
import { getFeedEntries } from '$lib/server/posts-feed';
import { firstPage } from '$lib/server/list-pages';
import { postsByDayArray } from '$lib/server/posts-page';
import { error } from '@sveltejs/kit';

export const load: PageServerLoad = async ({ params }) => {
	const year = params.year;

	// Validate year format
	if (!/^\d{4}$/.test(year)) {
		throw error(404, 'Not found');
	}

	const allPosts = await getAllPosts();
	const postsInYear = allPosts.filter(post => post.date.startsWith(year));

	if (postsInYear.length === 0) {
		throw error(404, 'No posts found for this year');
	}

	const { posts, pages } = firstPage(postsInYear, await getFeedEntries(), { years: [year] });

	return {
		postsMenuSelection: { years: [year] } as Partial<Facets>,
		year,
		postsByDay: postsByDayArray(posts),
		pages,
		totalPosts: postsInYear.length
	};
};
