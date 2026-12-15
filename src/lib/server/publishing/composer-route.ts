import { error } from '@sveltejs/kit';
import { draftsConfig, publishingConfig, type PublishingEnvironment } from './config';
import { createDraftStore } from './composer';
import { createHubDraftStore, hubClient } from './drafts-hub';
import { hubConfig } from './drafts-hub-config';
import { editorSession } from './syndication-editor';

export { hubConfig };

/** Response headers for owner-only composer pages. */
export const COMPOSER_HEADERS = { 'cache-control': 'no-store', 'content-security-policy': "frame-ancestors 'none'; base-uri 'self'; form-action 'self'", 'referrer-policy': 'same-origin', 'x-robots-tag': 'noindex, nofollow' };

/**
 * Where composer drafts are kept: the Otso drafts hub when `DRAFTS_HUB_URL` is set, with the
 * drafts repository behind it for files the hub doesn't hold yet; the drafts repository alone otherwise.
 */
export function draftStore(env: PublishingEnvironment | undefined) {
	const config = draftsConfig(env);
	if (!config) return undefined;
	const github = createDraftStore(config);
	const hub = hubConfig(env);
	return hub ? createHubDraftStore(hubClient(hub), github) : github;
}

export async function composerContext(request: Request, env: PublishingEnvironment | undefined) {
	const session = await editorSession(request, env ?? {});
	if (!session) return null;
	const config = publishingConfig(env);
	if (!config) error(503, 'Publishing is unavailable.');
	return { session, config, drafts: draftStore(env) };
}
