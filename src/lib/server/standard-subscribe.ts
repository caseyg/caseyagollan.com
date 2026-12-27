/**
 * Following the site on Standard.site: a reader signs in to their own AT Protocol account and the
 * site writes one `site.standard.graph.subscription` record there, pointing at the site's
 * publication (https://standard.site/docs/lexicons/subscription). Apps that read Standard.site then
 * show new documents to them.
 *
 * The Worker is a second confidential OAuth client beside the owner's Bluesky one
 * (`publishing/bluesky-oauth.ts`), sharing its signing key and its identity checks. It asks for
 * nothing but creating that one kind of record, uses the token once and revokes it, and keeps
 * nothing about the reader. What a sign-in in progress needs travels in the reader's own cookie for
 * ten minutes, so abandoned ones leave nothing behind and only the browser that began can finish.
 */
import { PUBLICATION_URI, SUBSCRIPTION_COLLECTION } from '../atproto';
import { authorizationServer, clientKey, HANDLE, resolveDid, resolveHandle, serverPost, type ServerMetadata } from './publishing/bluesky-oauth';
import { base64url, dpopProof, generateSigningKey, publicJwk, randomToken, sha256, type SigningKey } from './publishing/dpop';
import { DeliveryError, safePublicFetch, type PublicFetcher } from './publishing/public-fetch';

export const SUBSCRIBE_SCOPE = `atproto repo:${SUBSCRIPTION_COLLECTION}?action=create`;
const PENDING_TTL = 10 * 60_000;
const DID = /^did:(plc:[a-z2-7]{24}|web:[a-z0-9.-]+)$/;

/** A problem the reader can fix, in words to show them. */
export class FollowError extends Error {}

export interface SubscribeClient {
	bucket: R2Bucket;
	clientId: string;
	redirectUri: string;
}

/** The client at this origin. OAuth needs HTTPS, so there is none on a plain-HTTP dev server. */
export function subscribeClient(origin: string, bucket: R2Bucket | undefined): SubscribeClient | undefined {
	if (!bucket || !origin.startsWith('https://')) return;
	return { bucket, clientId: `${origin}/oauth/subscribe/client-metadata.json`, redirectUri: `${origin}/oauth/subscribe/callback` };
}

/**
 * What a reader typed, as a handle or DID, or undefined when it isn't one. A leading @ is how
 * people write handles; a bare name is taken as a bsky.social handle.
 */
export function readHandle(value: string): string | undefined {
	let handle = value.trim().replace(/^@/, '').replace(/^at:\/\//, '').toLowerCase();
	if (!handle || handle.includes('@') || handle.length > 253) return;
	if (DID.test(handle)) return handle;
	if (!handle.includes('.')) handle += '.bsky.social';
	return HANDLE.test(handle) ? handle : undefined;
}

/** A same-site path to come back to, or the posts page. */
export function returnPath(value: unknown, origin: string): string {
	if (typeof value !== 'string' || value.length > 500) return '/posts';
	try {
		const url = new URL(value, origin);
		if (url.origin !== origin) return '/posts';
		url.searchParams.delete('subscribe');
		url.searchParams.delete('as');
		// A path that starts with two slashes would be another site.
		return url.pathname.replace(/^[/]+/, '/') + url.search;
	} catch { return '/posts'; }
}

export async function clientMetadata(client: SubscribeClient): Promise<Record<string, unknown>> {
	const key = await clientKey(client.bucket);
	const origin = new URL(client.clientId).origin;
	return {
		client_id: client.clientId,
		client_name: 'Casey Gollan',
		client_uri: origin,
		application_type: 'web',
		grant_types: ['authorization_code'],
		response_types: ['code'],
		redirect_uris: [client.redirectUri],
		scope: SUBSCRIBE_SCOPE,
		token_endpoint_auth_method: 'private_key_jwt',
		token_endpoint_auth_signing_alg: 'ES256',
		dpop_bound_access_tokens: true,
		jwks: { keys: [{ ...publicJwk(key.publicJwk), kid: key.kid, alg: 'ES256', use: 'sig' }] }
	};
}

interface Pending { state: string; verifier: string; did: string; handle: string; pds: string; server: ServerMetadata; dpopKey: SigningKey; nonce?: string; back: string; createdAt: number }

/** Begin following: finds the reader's account, and returns its sign-in page and the cookie to finish with. */
export async function startSubscribe(client: SubscribeClient, typed: string, back: string, fetcher: PublicFetcher = safePublicFetch, now = Date.now()): Promise<{ location: string; cookie: string }> {
	const account = readHandle(typed);
	if (!account) throw new FollowError('That doesn’t look like an email address or a handle.');
	let did: string, identity: Awaited<ReturnType<typeof resolveDid>>;
	try {
		did = account.startsWith('did:') ? account : await resolveHandle(account, fetcher);
		identity = await resolveDid(did, fetcher);
	} catch { throw new FollowError(`Couldn’t find @${account}.`); }
	// A handle must point back at the DID that claims it.
	if (!account.startsWith('did:') && identity.handle !== account) throw new FollowError(`Couldn’t find @${account}.`);
	const server = await authorizationServer(identity.pds, fetcher);
	const state = randomToken(), verifier = randomToken(48), dpopKey = await generateSigningKey();
	const result = await serverPost(client, server, server.pushed_authorization_request_endpoint, {
		response_type: 'code', redirect_uri: client.redirectUri, scope: SUBSCRIBE_SCOPE, state,
		code_challenge: await sha256(verifier), code_challenge_method: 'S256', login_hint: identity.handle ?? did
	}, dpopKey, undefined, fetcher);
	if ((result.status !== 201 && result.status !== 200) || typeof result.json.request_uri !== 'string') throw new DeliveryError('Your account’s server refused the sign-in.', result.status >= 500);
	const pending: Pending = { state, verifier, did, handle: identity.handle ?? did, pds: identity.pds, server, dpopKey, nonce: result.nonce, back, createdAt: now };
	const target = new URL(server.authorization_endpoint);
	target.searchParams.set('client_id', client.clientId);
	target.searchParams.set('request_uri', result.json.request_uri);
	return { location: target.href, cookie: followCookie(base64url(new TextEncoder().encode(JSON.stringify(pending)))) };
}

export type FollowStatus = 'followed' | 'following' | 'follow-failed';
export interface FollowResult { back: string; status?: FollowStatus; handle?: string }

/** Finish following from the callback. A reader who said no comes back with no status at all. */
export async function finishSubscribe(client: SubscribeClient, request: Request, fetcher: PublicFetcher = safePublicFetch, now = Date.now()): Promise<FollowResult> {
	const query = new URL(request.url).searchParams;
	const pending = readPending(request);
	if (!pending) return { back: '/posts', status: 'follow-failed' };
	const back = returnPath(pending.back, new URL(client.clientId).origin);
	const valid = now - pending.createdAt <= PENDING_TTL && query.get('state') === pending.state && query.get('iss') === pending.server.issuer;
	if (valid && query.get('error') === 'access_denied') return { back };
	const code = query.get('code');
	if (!valid || !code) return { back, status: 'follow-failed' };
	try {
		return { back, status: await follow(client, pending, code, fetcher, now), handle: pending.handle };
	} catch (cause) {
		console.error('standard_subscribe_failed', cause);
		return { back, status: 'follow-failed' };
	}
}

/** Writes the subscription unless the reader already has one, then revokes the token. */
async function follow(client: SubscribeClient, pending: Pending, code: string, fetcher: PublicFetcher, now: number): Promise<FollowStatus> {
	const { status, json, nonce } = await serverPost(client, pending.server, pending.server.token_endpoint, { grant_type: 'authorization_code', code, redirect_uri: client.redirectUri, code_verifier: pending.verifier }, pending.dpopKey, pending.nonce, fetcher);
	if (status !== 200 || typeof json.access_token !== 'string' || String(json.token_type).toLowerCase() !== 'dpop') throw new DeliveryError(`Token request refused (HTTP ${status})`, false);
	const token = json.access_token;
	try {
		if (json.sub !== pending.did) throw new DeliveryError('Signed in to a different account', false);
		if (await alreadyFollows(pending.pds, pending.did, fetcher)) return 'following';
		const created = await pdsPost(pending, token, '/xrpc/com.atproto.repo.createRecord', {
			repo: pending.did, collection: SUBSCRIPTION_COLLECTION,
			record: { $type: SUBSCRIPTION_COLLECTION, publication: PUBLICATION_URI, createdAt: new Date(now).toISOString() }
		}, fetcher, now);
		if (!created.ok) throw new DeliveryError(`Subscription refused (HTTP ${created.status})`, false);
		return 'followed';
	} finally {
		if (pending.server.revocation_endpoint) await serverPost(client, pending.server, pending.server.revocation_endpoint, { token }, pending.dpopKey, nonce, fetcher).catch(() => undefined);
	}
}

/** Whether the reader's repo already has a subscription to the site's publication. Records are public. */
async function alreadyFollows(pds: string, did: string, fetcher: PublicFetcher): Promise<boolean> {
	let cursor: string | undefined;
	for (let page = 0; page < 5; page++) {
		const url = new URL(`${pds}/xrpc/com.atproto.repo.listRecords`);
		url.searchParams.set('repo', did);
		url.searchParams.set('collection', SUBSCRIPTION_COLLECTION);
		url.searchParams.set('limit', '100');
		if (cursor) url.searchParams.set('cursor', cursor);
		const response = await fetcher(url.href, { headers: { accept: 'application/json' } }).catch(() => undefined);
		if (!response?.ok) return false;
		const body = await response.json().catch(() => ({})) as { records?: { value?: { publication?: string } }[]; cursor?: string };
		if (body.records?.some(record => record.value?.publication === PUBLICATION_URI)) return true;
		if (!body.cursor || !body.records?.length) return false;
		cursor = body.cursor;
	}
	return false;
}

/** One DPoP-bound request to the reader's PDS, retried once for a nonce. */
async function pdsPost(pending: Pending, token: string, path: string, body: unknown, fetcher: PublicFetcher, now: number): Promise<Response> {
	const url = pending.pds + path;
	let nonce: string | undefined;
	for (let attempt = 0; ; attempt++) {
		const response = await fetcher(url, {
			method: 'POST', redirect: 'manual',
			headers: { 'content-type': 'application/json', authorization: `DPoP ${token}`, dpop: await dpopProof(pending.dpopKey, 'POST', url, { nonce, accessToken: token, now }) },
			body: JSON.stringify(body)
		});
		const next = response.headers.get('dpop-nonce');
		if (next && next !== nonce && attempt === 0 && (response.status === 401 || response.status === 400)) { nonce = next; continue; }
		return response;
	}
}

const COOKIE = '__Host-follow-oauth';

export function followCookie(value: string, maxAge = PENDING_TTL / 1000): string {
	return `${COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function readPending(request: Request): Pending | undefined {
	const value = request.headers.get('cookie')?.split(';').map((part) => part.trim()).find((part) => part.startsWith(COOKIE + '='))?.slice(COOKIE.length + 1);
	if (!value) return;
	try {
		const bytes = Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/')), (char) => char.charCodeAt(0));
		return JSON.parse(new TextDecoder().decode(bytes)) as Pending;
	} catch { return; }
}
