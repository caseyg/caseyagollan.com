import type { RequestHandler } from './$types';
import { subscribe, type SubscribeResult } from '$lib/server/buttondown';
import { FollowError, returnPath, startSubscribe, subscribeClient } from '$lib/server/standard-subscribe';
import { isHandle } from '$lib/subscribe-address';

export const prerender = false;

const PRIVATE = { 'Cache-Control': 'no-store' };

type Answer = SubscribeResult | { ok: true; status: 'redirect'; location: string } | { ok: false; status: 'follow-failed'; message: string };

/**
 * Subscribes a reader by whatever they typed: an email address goes to the newsletter, anything
 * else is a handle, answered with their account's sign-in page to follow on Standard.site. Takes
 * `{ address, back }` as JSON from `SubscribeForm`, or a plain form post without JavaScript, which
 * comes back to the page it was sent from.
 */
export const POST: RequestHandler = async ({ request, url, platform }) => {
	const json = request.headers.get('content-type')?.includes('application/json');
	const fields = json ? ((await request.json().catch(() => ({}))) as Record<string, unknown>) : Object.fromEntries(await request.formData().catch(() => new FormData()));
	// A field people never see; bots that fill it are told they succeeded.
	const trap = typeof fields.website === 'string' && fields.website !== '';
	// `email` is the field's older name, still sent by pages opened before it changed.
	const typed = fields.address ?? fields.email;
	const address = typeof typed === 'string' ? typed.trim() : '';
	const back = returnPath(json ? fields.back : request.headers.get('referer'), url.origin);

	const headers = new Headers(PRIVATE);
	let result: Answer;
	if (trap) result = { ok: true, status: 'subscribed' };
	else if (isHandle(address)) {
		const client = subscribeClient(url.origin, platform?.env?.PUBLISHING_STATE);
		if (!client) result = { ok: false, status: 'unavailable', message: 'Following by handle isn’t set up here yet.' };
		else {
			try {
				const { location, cookie } = await startSubscribe(client, address, back);
				result = { ok: true, status: 'redirect', location };
				headers.set('set-cookie', cookie);
			} catch (cause) {
				if (!(cause instanceof FollowError)) console.error('standard_subscribe_start_failed', cause);
				result = { ok: false, status: 'follow-failed', message: cause instanceof FollowError ? cause.message : 'That didn’t go through. Try again in a moment.' };
			}
		}
	} else result = await subscribe(platform?.env?.BUTTONDOWN_API_KEY, address, { ip: request.headers.get('cf-connecting-ip') });

	if (json) return Response.json(result, { status: result.ok ? 200 : result.status === 'invalid' ? 400 : result.status === 'unavailable' ? 503 : 502, headers });

	if (result.ok && result.status === 'redirect') {
		headers.set('Location', result.location);
		return new Response(null, { status: 303, headers });
	}
	const target = new URL(back, url.origin);
	target.searchParams.set('subscribe', result.status);
	headers.set('Location', `${target.pathname}${target.search}`);
	return new Response(null, { status: 303, headers });
};
