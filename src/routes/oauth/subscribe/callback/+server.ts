import type { RequestHandler } from './$types';
import { finishSubscribe, followCookie, subscribeClient } from '$lib/server/standard-subscribe';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer' };

/** Where a reader's account sends them back: writes the subscription, then returns to the page they followed from. */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const client = subscribeClient(url.origin, platform?.env?.PUBLISHING_STATE);
	if (!client) return new Response('Not found', { status: 404, headers: PRIVATE });
	const result = await finishSubscribe(client, request);
	const target = new URL(result.back, url.origin);
	if (result.status) target.searchParams.set('subscribe', result.status);
	if (result.handle) target.searchParams.set('as', result.handle);
	return new Response(null, { status: 303, headers: { ...PRIVATE, location: target.pathname + target.search, 'set-cookie': followCookie('', 0) } });
};
