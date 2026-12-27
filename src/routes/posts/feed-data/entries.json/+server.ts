import { error } from '@sveltejs/kit';
import { feedSource, readEntries } from '$lib/server/feed-source';
import { STREAM_BATCH } from '$lib/post-stream';
import type { RequestHandler } from './$types';

export const prerender = false;

/**
 * Feed entries by their places in the feed, `?v=<version>&at=3,17,40`, for a list of posts to draw as
 * it is scrolled to them. Places only mean something in one version of the feed: another answers 409.
 */
export const GET: RequestHandler = async ({ url, platform }) => {
	const places = (url.searchParams.get('at') ?? '').split(',').map((place) => (/^\d+$/.test(place) ? Number(place) : -1));
	if (places.length > STREAM_BATCH || places.includes(-1)) error(400, 'Ask for a few places in the feed');
	const source = feedSource(platform, url.origin);
	try {
		const index = await source.index();
		if (url.searchParams.get('v') !== index.version) return new Response('The feed has changed', { status: 409, headers: { 'cache-control': 'no-store' } });
		if (places.some((place) => place >= index.entries.length)) return new Response('Not found', { status: 404, headers: { 'cache-control': 'no-store' } });
		return Response.json(await readEntries(source, index.chunkSize, places), { headers: { 'cache-control': 'private, max-age=3600' } });
	} catch (cause) {
		console.error('Could not read feed entries', cause);
		error(503, 'Posts temporarily unavailable. Please try again shortly.');
	}
};
