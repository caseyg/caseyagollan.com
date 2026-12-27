/** Shared by the Are.na OAuth routes: the client config, and the cookie that ties a sign-in to one browser. */
import { publishingConfig, type PublishingEnvironment } from './config';
import { arenaOAuthConfig, type ArenaOAuthConfig } from './arena-oauth';

export const BINDING_COOKIE = '__Host-arena-oauth';
export const PRIVATE = { 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow' };

/** The OAuth client, when publishing is on, the app is named, and this is the site's own origin. */
export function oauthFor(env: PublishingEnvironment | undefined, requestUrl: string): ArenaOAuthConfig | undefined {
	const config = publishingConfig(env);
	const oauth = config && arenaOAuthConfig(config.me, config.state, env?.ARENA_CLIENT_ID);
	return oauth && new URL(requestUrl).origin === oauth.origin ? oauth : undefined;
}
export function bindingCookie(value: string, maxAge = 600): string {
	return `${BINDING_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}
export function readBinding(request: Request): string | undefined {
	return request.headers.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(BINDING_COOKIE + '='))?.slice(BINDING_COOKIE.length + 1);
}
