/**
 * The composer's live socket for a draft on the Otso drafts hub (`/new/live/<id>`, see
 * `src/lib/drafts-live.ts`): the owner's browser opens it on the site, and the Worker opens the
 * hub's `/v1/drafts/<id>/sync` with the site's own token and hands the browser that socket. So the
 * hub needs no CORS and the browser never holds a token the hub accepts. `/new/live/drafts` is the
 * same for the hub's `/v1/drafts/events`, which says when any draft changes (`src/lib/drafts-events.ts`).
 */
import { DRAFT_EVENTS_PATH } from '../../drafts-events';
import { HUB_DRAFT_ID, LIVE_DRAFT_PATH } from '../../drafts-live';
import { authSettings, authStore } from '../indieauth/contracts';
import type { PublishingEnvironment } from './config';
import { hubConfig } from './drafts-hub-config';

const refuse = (status: number, message: string) => new Response(message, { status, headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store' } });

function sameOrigin(request: Request): boolean {
	const origin = request.headers.get('origin');
	try { return !!origin && new URL(origin).host === new URL(request.url).host; }
	catch { return false; }
}

/** The owner's session, as `editorSession` reads it (that module is too large to bring into the Worker's entry). */
async function signedIn(request: Request, env: PublishingEnvironment): Promise<boolean> {
	const settings = authSettings(env), rpc = authStore(env);
	if (!settings || !rpc || new URL(request.url).origin !== new URL(settings.issuer).origin) return false;
	const token = request.headers.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith('__Host-indieauth-session='))?.slice('__Host-indieauth-session='.length);
	return !!token && !!(await rpc.invoke('session', { token }));
}

export const isLiveDraftPath = (pathname: string) => pathname.startsWith(LIVE_DRAFT_PATH);

export async function draftLiveSocket(request: Request, env: PublishingEnvironment): Promise<Response> {
	const { pathname } = new URL(request.url);
	const events = pathname === DRAFT_EVENTS_PATH;
	const id = pathname.slice(LIVE_DRAFT_PATH.length);
	if (!events && !HUB_DRAFT_ID.test(id)) return refuse(404, 'Not found');
	if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') return refuse(426, 'A draft is edited live over a WebSocket.');
	if (!sameOrigin(request)) return refuse(403, 'Forbidden');
	const hub = hubConfig(env);
	if (!hub) return refuse(404, 'Not found');
	if (!(await signedIn(request, env).catch(() => false))) return refuse(403, 'Only the owner edits drafts.');
	try {
		const token = await hub.token();
		const target = new Request(new URL(events ? '/v1/drafts/events' : `/v1/drafts/${id}/sync`, hub.url), { headers: { Upgrade: 'websocket', Authorization: `Bearer ${token}` } });
		const answer = await (hub.fetch ?? fetch)(target);
		if (answer.status === 101) return answer;
		console.error(JSON.stringify({ event: 'drafts_live_refused', status: answer.status }));
		return refuse(502, 'The drafts hub didn’t open the draft.');
	} catch {
		console.error(JSON.stringify({ event: 'drafts_live_failed' }));
		return refuse(502, 'The drafts hub didn’t open the draft.');
	}
}
