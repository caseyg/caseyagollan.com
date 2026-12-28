import { getAllPosts, getPostsByType, POST_TYPES, POST_TYPE_PLURALS } from '$lib/posts';
import { getFeedEntries } from '$lib/server/posts-feed';
import { firstPage } from '$lib/server/list-pages';
import { postWall, wallEntries } from '$lib/server/post-wall';
import { postsByDayArray } from '$lib/server/posts-page';
import { error } from '@sveltejs/kit';
import { type Facets, TYPE_ICONS, wallOf, type PostType } from '$lib/posts-filter';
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

	// Photos and videos are a wall of tiles, which needs only each post's first one, date and address.
	const wallType = wallOf({ types: [singularType as PostType] });
	const tiles = wallType && wallEntries(await getFeedEntries(), wallType).map(({ at: _, ...item }) => item);
	const wall = wallType && tiles && { type: wallType, ...postWall(tiles) };

	return {
		postsMenuSelection: { types: [singularType as PostType] } as Partial<Facets>,
		type: singularType,
		typeIcon: TYPE_ICONS[singularType as keyof typeof TYPE_ICONS] || '📌',
		typePlural: POST_TYPE_PLURALS[singularType],
		feeds: { title: capitalize(POST_TYPE_PLURALS[singularType]), feeds: typeFeeds(POST_TYPE_PLURALS[singularType]) } satisfies ScopedFeeds,
		postsByDay: wall ? [] : postsByDayArray(shown),
		wall,
		pages,
		totalPosts: tiles?.length ?? posts.length
	};
};
