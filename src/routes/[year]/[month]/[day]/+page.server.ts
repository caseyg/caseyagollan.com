import type { Facets } from '$lib/posts-filter';
import type { PageServerLoad } from './$types';
import { getAllPosts, postsOnDay, rollupIndexPosts } from '$lib/posts';
import { error } from '@sveltejs/kit';
import { onThisDay } from '$lib/on-this-day';

export const load: PageServerLoad = async ({ params }) => {
	const { year, month, day } = params;

	// Validate year, month, and day format
	if (!/^\d{4}$/.test(year) || !/^\d{2}$/.test(month) || !/^\d{2}$/.test(day)) {
		throw error(404, 'Not found');
	}

	const dateKey = `${year}-${month}-${day}`;
	const allPosts = await getAllPosts();
	const dayPosts = postsOnDay(allPosts, dateKey);

	if (dayPosts.length === 0) {
		throw error(404, 'No posts found for this day');
	}

	return {
		postsMenuSelection: { years: [params.year] } as Partial<Facets>,
		year,
		month,
		day,
		dateKey,
		posts: rollupIndexPosts(dayPosts),
		onThisDay: onThisDay(allPosts, dateKey),
		totalPosts: rollupIndexPosts(dayPosts).length
	};
};
