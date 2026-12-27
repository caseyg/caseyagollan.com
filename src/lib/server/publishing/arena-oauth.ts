/**
 * Are.na sign-in for the ongoing import (`pesos/arena.ts`), after `mastodon-oauth.ts`.
 *
 * Casey registered the app at are.na/oauth/applications; `ARENA_CLIENT_ID` names it. It is a public
 * client (authorization code with PKCE), so there is no secret. The scope is `read`, tokens don't
 * expire, and Are.na has no address for revoking one, so disconnecting only forgets it here.
 *
 * The import works without it, as a guest at 30 requests a minute. The token never widens what is
 * imported: `planArena` drops anything not public or closed.
 */
import { ARENA_USER } from '../../arena';
import { DeliveryError, safePublicFetch, type PublicFetcher } from './public-fetch';
import { randomToken, sha256 } from './dpop';

const PREFIX = 'private/arena-oauth/';
const SESSION = PREFIX + 'session.json';
const pendingKey = async (state: string) => `${PREFIX}pending/${await sha256(state)}.json`;
const PENDING_TTL = 10 * 60_000;
const AUTHORIZE = 'https://www.are.na/oauth/authorize';
const API = 'https://api.are.na/v3';

export interface ArenaOAuthConfig {
	bucket: R2Bucket;
	clientId: string;
	origin: string;
	redirectUri: string;
}
export function arenaOAuthConfig(me: string, bucket: R2Bucket | undefined, clientId: string | undefined): ArenaOAuthConfig | undefined {
	if (!bucket || !clientId?.trim()) return;
	let origin: string;
	try { origin = new URL(me).origin; } catch { return; }
	if (!origin.startsWith('https://')) return;
	return { bucket, clientId: clientId.trim(), origin, redirectUri: `${origin}/oauth/arena/callback` };
}

interface Pending { verifier: string; binding: string; createdAt: number }
interface StoredSession {
	accessToken: string;
	account: string;
	connectedAt: number;
	/** Set when Are.na refused the token; Casey connects again. */
	broken?: { at: number; reason: string };
}
/** What /account shows. Never includes the token. */
export interface ArenaConnection {
	connected: boolean;
	account?: string;
	accountUrl?: string;
	connectedAt?: number;
	broken?: { at: number; reason: string };
}

async function readJson<T>(bucket: R2Bucket, key: string): Promise<{ value: T; etag: string } | undefined> {
	const object = await bucket.get(key);
	if (!object) return;
	try { return { value: await object.json<T>(), etag: object.etag }; } catch { return; }
}
async function body(response: Response): Promise<Record<string, unknown>> {
	try { const value = await response.json(); return value && typeof value === 'object' ? (value as Record<string, unknown>) : {}; } catch { return {}; }
}

/** Are.na's page to send Casey to. `binding` is also set as a cookie, so only this browser can finish. */
export async function startConnect(config: ArenaOAuthConfig, binding: string, now = Date.now()): Promise<string> {
	const state = randomToken(), verifier = randomToken(48);
	await config.bucket.put(await pendingKey(state), JSON.stringify({ verifier, binding: await sha256(binding), createdAt: now } satisfies Pending));
	const target = new URL(AUTHORIZE);
	for (const [key, value] of Object.entries({
		response_type: 'code', client_id: config.clientId, redirect_uri: config.redirectUri, scope: 'read', state,
		code_challenge: await sha256(verifier), code_challenge_method: 'S256'
	})) target.searchParams.set(key, value);
	return target.href;
}

/** Finish connecting from the callback's query, and store the session. */
export async function finishConnect(config: ArenaOAuthConfig, query: URLSearchParams, binding: string | undefined, fetcher: PublicFetcher = safePublicFetch, now = Date.now()): Promise<ArenaConnection> {
	const state = query.get('state');
	if (!state || state.length > 200) throw new DeliveryError('The Are.na sign-in has no state', false);
	const key = await pendingKey(state);
	const pending = (await readJson<Pending>(config.bucket, key))?.value;
	// Single use, whatever happens next.
	await config.bucket.delete(key);
	if (!pending || now - pending.createdAt > PENDING_TTL) throw new DeliveryError('This Are.na sign-in expired. Start again from your account page.', false);
	if (!binding || (await sha256(binding)) !== pending.binding) throw new DeliveryError('Finish connecting in the browser that started it.', false);
	const error = query.get('error');
	if (error) throw new DeliveryError(error === 'access_denied' ? 'Are.na access was not allowed.' : `Are.na refused the sign-in (${error.slice(0, 80)}).`, false);
	const code = query.get('code');
	if (!code || code.length > 500) throw new DeliveryError('The Are.na sign-in returned no code.', false);

	const response = await fetcher(`${API}/oauth/token`, {
		method: 'POST', redirect: 'manual', headers: { accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ grant_type: 'authorization_code', code, client_id: config.clientId, redirect_uri: config.redirectUri, code_verifier: pending.verifier })
	});
	const token = await body(response);
	if (!response.ok) throw new DeliveryError(`Are.na refused the token request (${typeof token.error === 'string' ? token.error.slice(0, 80) : `HTTP ${response.status}`})`, response.status >= 500 || response.status === 429);
	if (typeof token.access_token !== 'string' || String(token.token_type).toLowerCase() !== 'bearer') throw new DeliveryError('Invalid Are.na token response', true);

	const who = await fetcher(`${API}/me`, { redirect: 'manual', headers: { accept: 'application/json', authorization: `Bearer ${token.access_token}` } });
	const user = await body(who);
	if (!who.ok || typeof user.slug !== 'string') throw new DeliveryError('Are.na did not say which account signed in', who.status >= 500);
	// The import reads one profile; another account's token has no use here.
	if (user.slug !== ARENA_USER) throw new DeliveryError(`Sign in to Are.na as ${ARENA_USER}, not ${user.slug.slice(0, 80)}.`, false);
	const session: StoredSession = { accessToken: token.access_token, account: user.slug, connectedAt: now };
	await config.bucket.put(SESSION, JSON.stringify(session));
	return connectionOf(session);
}

const connectionOf = (stored: StoredSession | undefined): ArenaConnection =>
	stored ? { connected: !stored.broken, account: stored.account, accountUrl: `https://www.are.na/${stored.account}`, connectedAt: stored.connectedAt, ...(stored.broken ? { broken: stored.broken } : {}) } : { connected: false };

export const connectionStatus = async (config: ArenaOAuthConfig): Promise<ArenaConnection> => connectionOf((await readJson<StoredSession>(config.bucket, SESSION))?.value);

export const disconnect = (config: ArenaOAuthConfig): Promise<void> => config.bucket.delete(SESSION);

/** The token to read Are.na with, when connected and still accepted. */
export async function arenaToken(config: ArenaOAuthConfig | undefined): Promise<string | undefined> {
	const stored = config && (await readJson<StoredSession>(config.bucket, SESSION))?.value;
	return stored && !stored.broken ? stored.accessToken : undefined;
}

/** Are.na answered 401: the token is gone for good, so /account asks for a new connection. */
export async function noteRefused(config: ArenaOAuthConfig, now = Date.now()): Promise<void> {
	const stored = await readJson<StoredSession>(config.bucket, SESSION);
	if (stored && !stored.value.broken) await config.bucket.put(SESSION, JSON.stringify({ ...stored.value, broken: { at: now, reason: 'Are.na refused the token (HTTP 401)' } } satisfies StoredSession), { onlyIf: { etagMatches: stored.etag } });
}
