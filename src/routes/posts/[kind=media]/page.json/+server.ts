import type { MediaKind } from '$lib/media-gallery';
import { mediaPage } from '$lib/server/media-page';
import type { RequestHandler } from './$types';

export const prerender = false;

/** A page of a gallery's tiles, asked for as its wall is scrolled to them. */
export const GET: RequestHandler = async (event) => {
	const query = event.url.searchParams;
	return Response.json((await mediaPage(event, event.params.kind as MediaKind, query.get('by') === 'casey', query.get('page') ?? '1')).items);
};
