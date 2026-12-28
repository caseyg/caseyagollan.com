import { error } from '@sveltejs/kit';
import { WALLS, type WallName } from '$lib/media-gallery';
import { parseFacets, wallOf } from '$lib/posts-filter';
import { postWall, wallShown } from '$lib/server/post-wall';
import type { RequestHandler } from './$types';

export const prerender = false;

/** A page of the tiles of a selection of photos or videos, `?types=photos&page=2`, asked for as the wall is scrolled to them. */
export const GET: RequestHandler = async ({ params, url, platform }) => {
	const facets = parseFacets(url.searchParams);
	const page = Number(url.searchParams.get('page') ?? 1);
	const wall = wallOf(facets);
	if (!wall || wall !== WALLS[params.wall as WallName] || !Number.isSafeInteger(page) || page < 1) error(404, 'Not found');
	return Response.json(postWall(await wallShown(platform, url.origin, wall, facets), page).items);
};
