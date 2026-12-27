import type { MediaKind } from '$lib/media-gallery';
import { mediaPages } from '$lib/server/media-page';
import type { RequestHandler } from './$types';

export const prerender = false;

/** More of a gallery, as its page is scrolled: `?page=2`, or `?page=2&to=9` to come back to where a visitor was. */
export const GET: RequestHandler = async (event) => {
	const query = event.url.searchParams;
	const from = query.get('page') ?? '1';
	const { items, page } = await mediaPages(event, event.params.kind as MediaKind, query.get('by') === 'casey', from, query.get('to') ?? from);
	return Response.json({ items, page });
};
