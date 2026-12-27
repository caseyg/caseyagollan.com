import type { RequestHandler } from './$types';
import { clientMetadata, subscribeClient } from '$lib/server/standard-subscribe';

export const prerender = false;

/** The OAuth client readers sign in to when they follow on Standard.site; its URL is the client id. */
export const GET: RequestHandler = async ({ url, platform }) => {
	const client = subscribeClient(url.origin, platform?.env?.PUBLISHING_STATE);
	if (!client) return new Response('Not found', { status: 404 });
	return Response.json(await clientMetadata(client), { headers: { 'cache-control': 'public, max-age=600', 'access-control-allow-origin': '*' } });
};
