import type { RequestHandler } from './$types';
import { ownerRequest } from '$lib/server/owner-request';
import { publishingConfig } from '$lib/server/publishing/config';
import { HUB_DRAFT_ID } from '$lib/server/publishing/drafts-hub';
import { uploadKey } from '$lib/server/publishing/media';
import { isPostLayout } from '$lib/video-layout';
import { videoPostJob, videoPostsEnabled } from '$lib/server/video-post/access';

const PRIVATE = { 'cache-control': 'no-store', vary: 'Cookie' };
const refuse = (status: number, error: string) => Response.json({ error }, { status, headers: PRIVATE });

/**
 * Turning a video in a draft into a post (`src/lib/server/video-post/`), for the signed-in owner.
 * `GET ?draft=` answers `{ status }`, how far the draft's job has got (null when it has none), and
 * with `&follow` everything it does until it is over, a line of JSON each (`VideoPostNews`);
 * `POST { draft, video, layout }` (CSRF, `x-csrf-token`; `src/lib/video-layout.ts`) starts it or carries on; `POST { draft, stop: true }` stops it.
 */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const env = platform?.env;
	const owner = await ownerRequest(request, env);
	if (owner instanceof Response) return owner;
	const draft = (url.searchParams.get('draft') ?? '').toUpperCase();
	if (!env || !videoPostsEnabled(env)) return refuse(404, 'Videos can’t be turned into posts here.');
	if (!HUB_DRAFT_ID.test(draft)) return refuse(400, 'That isn’t a draft on the drafts hub.');
	// Unchanged on its way: held back to be compressed, it would arrive in lumps.
	if (url.searchParams.has('follow')) return new Response(await videoPostJob(env, draft).follow(), { headers: { ...PRIVATE, 'cache-control': 'no-store, no-transform', 'content-type': 'application/x-ndjson' } });
	return Response.json({ status: await videoPostJob(env, draft).status() }, { headers: PRIVATE });
};

export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const owner = await ownerRequest(request, env, { write: true });
	if (owner instanceof Response) return owner;
	const config = publishingConfig(env);
	if (!env || !config || !videoPostsEnabled(env)) return refuse(404, 'Videos can’t be turned into posts here.');
	const body = await request.json().catch(() => null) as { draft?: unknown; video?: unknown; layout?: unknown; stop?: unknown } | null;
	const draft = typeof body?.draft === 'string' ? body.draft.toUpperCase() : '';
	if (!HUB_DRAFT_ID.test(draft)) return refuse(400, 'That isn’t a draft on the drafts hub.');
	const job = videoPostJob(env, draft);
	if (body?.stop === true) return Response.json({ status: await job.stop() }, { headers: PRIVATE });
	if (typeof body?.video !== 'string' || !/\.(?:mp4|mov)$/.test(uploadKey(config, body.video) ?? '')) return refuse(400, 'Only a video uploaded to this site can be turned into a post.');
	return Response.json({ status: await job.start(draft, body.video, isPostLayout(body.layout) ? body.layout : undefined) }, { headers: PRIVATE });
};
