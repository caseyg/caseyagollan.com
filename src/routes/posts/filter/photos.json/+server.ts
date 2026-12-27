import { error } from '@sveltejs/kit';
import { parseFacets } from '$lib/posts-filter';
import { isPhotoWall, photosShown, photoWall } from '$lib/server/photo-wall';
import type { RequestHandler } from './$types';

export const prerender = false;

/** A page of the tiles of a selection of photos, `?types=photos&page=2`, asked for as the wall is scrolled to them. */
export const GET: RequestHandler = async ({ url, platform }) => {
	const facets = parseFacets(url.searchParams);
	const page = Number(url.searchParams.get('page') ?? 1);
	if (!isPhotoWall(facets) || !Number.isSafeInteger(page) || page < 1) error(404, 'Not found');
	return Response.json(photoWall(await photosShown(platform, url.origin, facets), page).items);
};
