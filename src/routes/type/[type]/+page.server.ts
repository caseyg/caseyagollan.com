import { getAllPosts, getPostsByType, POST_TYPES, POST_TYPE_PLURALS } from '$lib/posts';
import { getFeedEntries } from '$lib/server/posts-feed';
import { firstPage } from '$lib/server/list-pages';
import { postsByDayArray } from '$lib/server/posts-page';
import { error } from '@sveltejs/kit';
import { type Facets, TYPE_ICONS, type PostType } from '$lib/posts-filter';
import type { PageServerLoad } from './$types';
import { typeFeeds, type ScopedFeeds } from '$lib/feeds';


const capitalize = (value: string) => value.charAt(0).toUpperCase() + value.slice(1);

export const load: PageServerLoad = async ({ params }) => {
	const { type } = params;

	// Validate type - accept both singular and plural forms
	const singularType = Object.entries(POST_TYPE_PLURALS).find(
		([singular, plural]) => plural === type || singular === type
	)?.[0];

	if (!singularType || !POST_TYPES.includes(singularType as typeof POST_TYPES[number])) {
		throw error(404, `Post type "${type}" not found`);
	}

	const allPosts = await getAllPosts();
	const posts = getPostsByType(allPosts, singularType);

	const { posts: shown, pages } = firstPage(posts, await getFeedEntries(), { types: [singularType as PostType] });

	// Photos render as a gallery, which needs only each post's photos, date and address.
	const photos =
		singularType === 'photo'
			? shown.filter((post) => post.photo?.length).map(({ slug, date, photo }) => ({ slug, date, photo }))
			: undefined;

	return {
		postsMenuSelection: { types: [singularType as PostType] } as Partial<Facets>,
		type: singularType,
		typeIcon: TYPE_ICONS[singularType as keyof typeof TYPE_ICONS] || '📌',
		typePlural: POST_TYPE_PLURALS[singularType],
		feeds: { title: capitalize(POST_TYPE_PLURALS[singularType]), feeds: typeFeeds(POST_TYPE_PLURALS[singularType]) } satisfies ScopedFeeds,
		postsByDay: photos ? [] : postsByDayArray(shown),
		photos,
		pages,
		totalPosts: photos ? posts.filter((post) => post.photo?.length).length : posts.length
	};
};
