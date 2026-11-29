import type { RequestHandler } from './$types';
import { publishingConfig, type PublishingEnvironment } from '$lib/server/publishing/config';
import { clearDeliveryQueue, deliveryBacklog, deliveryOn, setDeliveryOn, skipDeliveryBacklog } from '$lib/server/publishing/delivery';
import { listQueue, retryJob, setAsideJob } from '$lib/server/publishing/outbox';
import { readTemplates, writeTemplates } from '$lib/server/publishing/syndication-templates';
import { queued } from '$lib/server/publishing/delivery-view';
import { safePublicFetch, type PublicFetcher } from '$lib/server/publishing/public-fetch';
import type { PublishingConfig } from '$lib/server/publishing/micropub';
import { ownerRequest } from '$lib/server/owner-request';
import type { DeliveryState } from '$lib/delivery-queue';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };
type Environment = PublishingEnvironment & { ASSETS?: Pick<Fetcher, 'fetch'> };

/** The site's own pages come from its assets: a Worker fetching its own address does not reach itself. */
function siteFetcher(env: Environment, me: string): PublicFetcher {
	const origin = new URL(me).origin;
	return (url, init) => (env.ASSETS && new URL(url).origin === origin ? env.ASSETS.fetch(new Request(url, { headers: init?.headers })) : safePublicFetch(url, init));
}

async function state(config: PublishingConfig & { state: R2Bucket }, fetcher: PublicFetcher): Promise<DeliveryState> {
	const on = await deliveryOn(config.state);
	const queue = (await listQueue(config.state)).map(queued);
	// The backlog only matters before sending is turned on; while it is on, every run takes it in.
	const backlog = on ? null : await deliveryBacklog(config, fetcher).catch(() => null);
	return { on, queue, backlog, templates: await readTemplates(config.state) };
}

function setup(env: Environment | undefined) {
	const config = publishingConfig(env);
	return config?.state && env ? { config: config as PublishingConfig & { state: R2Bucket }, fetcher: siteFetcher(env, config.me) } : undefined;
}
const unavailable = () => Response.json({ error: 'Publishing is off here.' }, { status: 503, headers: PRIVATE });

/** Whether posts are sent automatically, and what is waiting. Owner only. */
export const GET: RequestHandler = async ({ request, platform }) => {
	const session = await ownerRequest(request, platform?.env);
	if (session instanceof Response) return session;
	const site = setup(platform?.env);
	if (!site) return unavailable();
	return Response.json(await state(site.config, site.fetcher), { headers: PRIVATE });
};

/**
 * `{ action: 'on', skip }` turns sending on, first forgetting the backlog when `skip` is set;
 * `off` turns it off; `retry` and `remove` take a queued job's `id`; `clear` empties the queue;
 * `templates` saves `{ bluesky, mastodon }`, how each network's copy is written.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const session = await ownerRequest(request, platform?.env, { write: true });
	if (session instanceof Response) return session;
	const site = setup(platform?.env);
	if (!site) return unavailable();
	const { config, fetcher } = site;
	const body = await request.json().catch(() => ({})) as { action?: string; id?: unknown; skip?: unknown; templates?: unknown };
	const id = typeof body.id === 'string' ? body.id : '';
	if (body.action === 'on') {
		if (body.skip === true) {
			try { await skipDeliveryBacklog(config, fetcher); }
			catch { return Response.json({ error: 'The backlog couldn’t be skipped, so sending is still off. Try again in a moment.' }, { status: 502, headers: PRIVATE }); }
		}
		await setDeliveryOn(config.state, true);
	} else if (body.action === 'off') await setDeliveryOn(config.state, false);
	else if (body.action === 'clear') await clearDeliveryQueue(config.state);
	else if (body.action === 'templates') {
		const saved = await writeTemplates(config.state, body.templates);
		if ('error' in saved) return Response.json({ error: saved.error }, { status: 400, headers: PRIVATE });
	}
	else if (body.action === 'retry' || body.action === 'remove') {
		const change = await (body.action === 'retry' ? retryJob : setAsideJob)(config.state, id);
		if (change === 'sending') return Response.json({ error: 'That post is being sent right now.' }, { status: 409, headers: PRIVATE });
	} else return Response.json({ error: 'Unknown action.' }, { status: 400, headers: PRIVATE });
	return Response.json(await state(config, fetcher), { headers: PRIVATE });
};
