import type { RequestHandler } from './$types';
import { connectionStatus, disconnect, startConnect } from '$lib/server/publishing/arena-oauth';
import { bindingCookie, oauthFor, PRIVATE } from '$lib/server/publishing/arena-oauth-routes';
import { randomToken } from '$lib/server/publishing/dpop';
import { ownerRequest } from '$lib/server/owner-request';
import { rateLimited } from '$lib/server/rate-limit';

export const prerender = false;

/** How the Are.na import is connected. Owner only; never returns the token. */
export const GET: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await ownerRequest(request, env);
	if (session instanceof Response) return session;
	const oauth = oauthFor(env, request.url);
	if (!oauth) return Response.json({ configured: false }, { headers: PRIVATE });
	return Response.json({ configured: true, connection: await connectionStatus(oauth) }, { headers: PRIVATE });
};

/** `{ action: 'connect' }` returns Are.na's sign-in page to open; `{ action: 'disconnect' }` forgets the session. */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const limited = await rateLimited(env?.FETCH_RATE_LIMITER, request, 'arena-oauth');
	if (limited) return limited;
	const session = await ownerRequest(request, env, { write: true });
	if (session instanceof Response) return session;
	const oauth = oauthFor(env, request.url);
	if (!oauth) return Response.json({ error: 'Are.na OAuth is not set up on this site.' }, { status: 503, headers: PRIVATE });
	const body = (await request.json().catch(() => ({}))) as { action?: string };
	if (body.action === 'disconnect') {
		await disconnect(oauth);
		return Response.json({ configured: true, connection: await connectionStatus(oauth) }, { headers: PRIVATE });
	}
	if (body.action !== 'connect') return Response.json({ error: 'Unknown action.' }, { status: 400, headers: PRIVATE });
	const binding = randomToken();
	return Response.json({ redirect: await startConnect(oauth, binding) }, { headers: { ...PRIVATE, 'set-cookie': bindingCookie(binding) } });
};
