import type { RequestHandler } from './$types';
import { MODELS_SOURCE, providerModels } from '$lib/ai-models';

export const prerender = false;

/** The models a model field suggests, as models.dev lists them now. Read from there at most every six hours. */
export const GET: RequestHandler = async ({ url, platform, fetch }) => {
	const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
	const key = new URL(url.pathname, url).href;
	const kept = await cache?.match(key).catch(() => undefined);
	if (kept) return new Response(kept.body, kept);
	try {
		const answer = await fetch(MODELS_SOURCE, { signal: AbortSignal.timeout(10_000) });
		if (!answer.ok) throw new Error(`models.dev answered ${answer.status}`);
		const response = Response.json({ providers: providerModels(await answer.json()) }, { headers: { 'cache-control': 'public, max-age=3600, s-maxage=21600' } });
		const saved = cache?.put(key, response.clone()).catch(() => undefined);
		if (saved) (platform as { ctx?: ExecutionContext } | undefined)?.ctx?.waitUntil(saved);
		return response;
	} catch (cause) {
		console.error('Model list:', cause);
		return Response.json({ error: 'The model list could not be read.' }, { status: 502, headers: { 'cache-control': 'no-store' } });
	}
};
