import { expect, test } from 'bun:test';
import { clientMetadata, finishSubscribe, readHandle, returnPath, startSubscribe, subscribeClient, SUBSCRIBE_SCOPE } from '../src/lib/server/standard-subscribe';
import { actorQuery, searchActors } from '../src/lib/actor-search';
import { isHandle } from '../src/lib/subscribe-address';
import { PUBLICATION_URI } from '../src/lib/atproto';

const DID = 'did:plc:abcdefghijklmnopqrstuvwx';
const PDS = 'https://pds.example.com';
const AS = 'https://auth.example.com';
const ORIGIN = 'https://caseyagollan.com';

function client() {
	const files = new Map<string, string>();
	const bucket = {
		async get(key: string) { const data = files.get(key); return data ? { etag: '1', json: async () => JSON.parse(data) } : null; },
		async put(key: string, data: string) { files.set(key, data); return { etag: '1' }; }
	};
	return { files, oauth: subscribeClient(ORIGIN, bucket as unknown as R2Bucket)! };
}

/** The reader's PDS and authorization server, both insisting on DPoP nonces. */
function network(options: { follows?: string[]; sub?: string; createStatus?: number } = {}) {
	const calls: { url: string; form?: URLSearchParams; json?: Record<string, unknown> }[] = [];
	const fetcher = async (url: string, init: RequestInit = {}) => {
		const form = init.body instanceof URLSearchParams ? init.body : undefined;
		calls.push({ url, form, json: typeof init.body === 'string' ? JSON.parse(init.body) : undefined });
		const nonce = () => JSON.parse(Buffer.from(new Headers(init.headers).get('dpop')!.split('.')[1], 'base64url').toString()).nonce;
		if (url.startsWith('https://cloudflare-dns.com/')) return Response.json({ Answer: url.includes('missing') ? [] : [{ type: 16, data: `"did=${DID}"` }] });
		if (url.endsWith('/.well-known/atproto-did')) return new Response('', { status: 404 });
		if (url === `https://plc.directory/${DID}`) return Response.json({ id: DID, alsoKnownAs: ['at://reader.example.com'], service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: PDS }] });
		if (url === `${PDS}/.well-known/oauth-protected-resource`) return Response.json({ authorization_servers: [AS] });
		if (url === `${AS}/.well-known/oauth-authorization-server`) return Response.json({
			issuer: AS, authorization_endpoint: `${AS}/authorize`, token_endpoint: `${AS}/token`, pushed_authorization_request_endpoint: `${AS}/par`, revocation_endpoint: `${AS}/revoke`,
			dpop_signing_alg_values_supported: ['ES256'], token_endpoint_auth_methods_supported: ['private_key_jwt'], scopes_supported: ['atproto'], authorization_response_iss_parameter_supported: true
		});
		if (url.startsWith(AS)) {
			if (nonce() !== 'as') return Response.json({ error: 'use_dpop_nonce' }, { status: 400, headers: { 'dpop-nonce': 'as' } });
			if (url.endsWith('/par')) return Response.json({ request_uri: 'urn:abc' }, { status: 201 });
			if (url.endsWith('/revoke')) return new Response(null);
			return Response.json({ access_token: 'access', token_type: 'DPoP', scope: SUBSCRIBE_SCOPE, sub: options.sub ?? DID });
		}
		if (url.includes('listRecords')) return Response.json({ records: (options.follows ?? []).map((publication) => ({ value: { publication } })) });
		if (url.endsWith('createRecord')) {
			if (nonce() !== 'pds') return Response.json({ error: 'use_dpop_nonce' }, { status: 401, headers: { 'dpop-nonce': 'pds' } });
			return Response.json({}, { status: options.createStatus ?? 200 });
		}
		throw new Error('Unexpected fetch ' + url);
	};
	return { fetcher, calls, to: (end: string) => calls.filter((call) => call.url.endsWith(end)) };
}

async function follow(options: Parameters<typeof network>[0] = {}, answer: Record<string, string> = { code: 'code' }, cookies = true) {
	const { oauth, files } = client(), net = network(options);
	const { location, cookie } = await startSubscribe(oauth, '@Reader.example.com', '/type/photos/?q=a', net.fetcher);
	const state = net.to('/par').at(-1)!.form!.get('state')!;
	const query = new URLSearchParams({ state, iss: AS, ...answer });
	const request = new Request(`${oauth.redirectUri}?${query}`, { headers: cookies ? { cookie: `other=1; ${cookie.split(';')[0]}` } : {} });
	return { result: await finishSubscribe(oauth, request, net.fetcher), net, location, cookie, files };
}

test('an @ inside makes an email address; anything else is a handle', () => {
	for (const handle of ['name.bsky.social', '@name.bsky.social', ' @name ', 'name']) expect(isHandle(handle)).toBe(true);
	for (const other of ['me@example.com', '', '  ', '@me@example.social']) expect(isHandle(other)).toBe(false);
	expect(readHandle(' @Name.Example.com ')).toBe('name.example.com');
	expect(readHandle('name')).toBe('name.bsky.social');
	expect(readHandle('two words')).toBeUndefined();
});

test('only same-site pages are returned to', () => {
	expect(returnPath('/tags/art/?subscribe=failed&q=1', ORIGIN)).toBe('/tags/art/?q=1');
	for (const away of ['https://evil.example/', '//evil.example/', undefined]) expect(returnPath(away, ORIGIN)).toBe('/posts');
	expect(new URL(returnPath(`${ORIGIN}//evil.example/`, ORIGIN), ORIGIN).origin).toBe(ORIGIN);
});

test('the client asks only to create a subscription, and there is none without HTTPS', async () => {
	const { oauth } = client();
	expect(await clientMetadata(oauth)).toMatchObject({ client_id: `${ORIGIN}/oauth/subscribe/client-metadata.json`, scope: 'atproto repo:site.standard.graph.subscription?action=create', grant_types: ['authorization_code'] });
	expect(subscribeClient('http://localhost:5173', {} as R2Bucket)).toBeUndefined();
});

test('following writes one subscription, revokes the token and keeps nothing', async () => {
	const { result, net, location, cookie, files } = await follow();
	expect(location).toStartWith(`${AS}/authorize?`);
	expect(cookie).toContain('HttpOnly; Secure; SameSite=Lax');
	expect(cookie.length).toBeLessThan(4000);
	expect(result).toEqual({ back: '/type/photos/?q=a', status: 'followed', handle: 'reader.example.com' });
	expect(net.to('createRecord').at(-1)!.json).toMatchObject({ repo: DID, collection: 'site.standard.graph.subscription', record: { publication: PUBLICATION_URI } });
	expect(net.to('/revoke').at(-1)!.form!.get('token')).toBe('access');
	expect([...files.keys()]).toEqual(['private/bluesky-oauth/client-key.json']);
});

test('someone already following is not subscribed twice', async () => {
	const { result, net } = await follow({ follows: ['at://other', PUBLICATION_URI] });
	expect(result.status).toBe('following');
	expect(net.to('createRecord')).toHaveLength(0);
	expect(net.to('/revoke').length).toBeGreaterThan(0);
});

test('saying no comes back quietly', async () => {
	expect((await follow({}, { error: 'access_denied' })).result).toEqual({ back: '/type/photos/?q=a' });
});

test('another browser, server or account, or a refused write, does not follow', async () => {
	expect((await follow({}, { code: 'code' }, false)).result).toEqual({ back: '/posts', status: 'follow-failed' });
	expect((await follow({}, { code: 'code', iss: 'https://evil.example' })).net.to('/token')).toHaveLength(0);
	expect((await follow({}, { code: 'code', state: 'x' })).net.to('/token')).toHaveLength(0);
	const wrong = await follow({ sub: 'did:plc:zzzzzzzzzzzzzzzzzzzzzzzz' });
	expect(wrong.result.status).toBe('follow-failed');
	expect(wrong.net.to('createRecord')).toHaveLength(0);
	expect((await follow({ createStatus: 403 })).result.status).toBe('follow-failed');
});

test('a handle that leads nowhere, or to someone else, is not found', async () => {
	const { oauth } = client(), net = network();
	for (const handle of ['missing.example.com', 'impostor.example.com']) await expect(startSubscribe(oauth, handle, '/posts', net.fetcher)).rejects.toThrow(`Couldn’t find @${handle}.`);
});

test('accounts are searched for a handle, never for an email address', async () => {
	expect(actorQuery('@Case')).toBe('Case');
	for (const none of ['', '@', 'c', '@c', 'casey@', 'casey@example.com']) expect(actorQuery(none)).toBe('');
	const urls: string[] = [];
	const fetcher = (async (url: string) => {
		urls.push(url);
		return Response.json({ actors: [{ handle: 'reader.example.com', displayName: ' Reader ', avatar: 'https://cdn.bsky.app/img/avatar/plain/x' }, { handle: 'handle.invalid' }, { handle: 'plain.example.com', displayName: '' }] });
	}) as unknown as typeof fetch;
	expect(await searchActors('a&b', { fetcher })).toEqual([{ handle: 'reader.example.com', name: 'Reader', avatar: 'https://cdn.bsky.app/img/avatar_thumbnail/plain/x' }, { handle: 'plain.example.com', name: undefined, avatar: undefined }]);
	expect(urls[0]).toEndWith('q=a%26b');
	expect(await searchActors('', { fetcher })).toEqual([]);
	expect(urls).toHaveLength(1);
});
