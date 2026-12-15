import { error } from '@sveltejs/kit';
import { authStore } from '../indieauth/contracts';
import { draftsConfig, publishingConfig, type PublishingEnvironment } from './config';
import { createDraftStore } from './composer';
import { createHubDraftStore, hubClient } from './drafts-hub';
import { editorSession } from './syndication-editor';

/** Response headers for owner-only composer pages. */
export const COMPOSER_HEADERS = { 'cache-control': 'no-store', 'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'", 'referrer-policy': 'same-origin', 'x-robots-tag': 'noindex, nofollow' };

/** The site's token for the drafts hub, for a few minutes per isolate: the auth store renews it before it runs out. */
let hubToken: { token: string; until: number } | undefined;

/**
 * Where composer drafts are kept: the Otso drafts hub when `DRAFTS_HUB_URL` is set, signed in
 * with a token the site issues itself, with the drafts repository behind it for files the hub
 * doesn't hold yet; the drafts repository alone otherwise.
 */
export function draftStore(env: PublishingEnvironment | undefined) {
	const config = draftsConfig(env);
	if (!config) return undefined;
	const github = createDraftStore(config);
	const url = env?.DRAFTS_HUB_URL?.trim();
	const auth = env ? authStore(env) : undefined;
	if (!url || !auth) return github;
	const hub = hubClient({
		url,
		fetch: env?.DRAFTS_HUB ? request => env.DRAFTS_HUB!.fetch(request) : undefined,
		token: async () => {
			if (hubToken && hubToken.until > Date.now()) return hubToken.token;
			const { token } = await auth.invoke('siteToken', { name: 'Drafts hub', scope: ['create'] });
			hubToken = { token, until: Date.now() + 5 * 60_000 };
			return token;
		}
	});
	return createHubDraftStore(hub, github);
}

export async function composerContext(request: Request, env: PublishingEnvironment | undefined) {
	const session = await editorSession(request, env ?? {});
	if (!session) return null;
	const config = publishingConfig(env);
	if (!config) error(503, 'Publishing is unavailable.');
	return { session, config, drafts: draftStore(env) };
}
