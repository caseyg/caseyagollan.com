import { expect, test } from 'bun:test';
import { arenaOAuthConfig, arenaToken, connectionStatus, disconnect, finishConnect, noteRefused, startConnect } from '../src/lib/server/publishing/arena-oauth';
import { sha256 } from '../src/lib/server/publishing/dpop';

function bucket() {
	const files = new Map<string, { etag: string; data: string }>();
	let version = 0;
	return {
		files,
		async get(key: string) { const value = files.get(key); return value ? { etag: value.etag, json: async () => JSON.parse(value.data) } : null; },
		async put(key: string, data: string) { files.set(key, { etag: String(++version), data }); return {}; },
		async delete(keys: string | string[]) { for (const key of [keys].flat()) files.delete(key); }
	};
}
function network(options: { slug?: string; error?: string } = {}) {
	const forms: URLSearchParams[] = [];
	const fetcher = async (url: string, init: RequestInit = {}) => {
		if (url === 'https://api.are.na/v3/oauth/token') {
			forms.push(init.body as URLSearchParams);
			return options.error ? Response.json({ error: options.error }, { status: 400 }) : Response.json({ access_token: 'token-1', token_type: 'Bearer', scope: 'read' });
		}
		if (url === 'https://api.are.na/v3/me') return new Headers(init.headers).get('authorization') === 'Bearer token-1' ? Response.json({ id: 862, slug: options.slug ?? 'casey-gollan' }) : new Response('', { status: 401 });
		throw new Error('Unexpected fetch ' + url);
	};
	return { fetcher, forms };
}
const setup = () => { const store = bucket(); return { store, config: arenaOAuthConfig('https://caseyagollan.com/', store as unknown as R2Bucket, 'client-1')! }; };
const back = (page: string, more: Record<string, string> = { code: 'code-1' }) => new URLSearchParams({ state: new URL(page).searchParams.get('state')!, ...more });

test('connecting asks Are.na to read only, with PKCE and no secret, and keeps the token', async () => {
	const { config } = setup(), net = network();
	const page = await startConnect(config, 'browser-1');
	const asked = new URL(page).searchParams;
	expect(page).toStartWith('https://www.are.na/oauth/authorize?');
	expect(Object.fromEntries(asked)).toMatchObject({ response_type: 'code', client_id: 'client-1', scope: 'read', redirect_uri: 'https://caseyagollan.com/oauth/arena/callback', code_challenge_method: 'S256' });
	const connection = await finishConnect(config, back(page), 'browser-1', net.fetcher);
	expect(connection).toMatchObject({ connected: true, account: 'casey-gollan', accountUrl: 'https://www.are.na/casey-gollan' });
	expect(await sha256(net.forms[0].get('code_verifier')!)).toBe(asked.get('code_challenge')!);
	expect(net.forms[0].has('client_secret')).toBe(false);
	expect(await arenaToken(config)).toBe('token-1');
	expect(JSON.stringify(await connectionStatus(config))).not.toContain('token-1');
});

test('a sign-in finishes once, in the browser that started it, within ten minutes', async () => {
	const { config } = setup(), net = network();
	const first = await startConnect(config, 'browser-1');
	await expect(finishConnect(config, back(first), 'browser-2', net.fetcher)).rejects.toThrow('browser that started it');
	await expect(finishConnect(config, back(first), 'browser-1', net.fetcher)).rejects.toThrow('expired');
	const second = await startConnect(config, 'browser-1', Date.now() - 11 * 60_000);
	await expect(finishConnect(config, back(second), 'browser-1', net.fetcher)).rejects.toThrow('expired');
	expect(net.forms).toEqual([]);
});

test('saying no, a refused code and another account leave nothing connected', async () => {
	const { config } = setup();
	await expect(finishConnect(config, back(await startConnect(config, 'b'), { error: 'access_denied' }), 'b', network().fetcher)).rejects.toThrow('not allowed');
	await expect(finishConnect(config, back(await startConnect(config, 'b')), 'b', network({ error: 'invalid_grant' }).fetcher)).rejects.toThrow('invalid_grant');
	await expect(finishConnect(config, back(await startConnect(config, 'b')), 'b', network({ slug: 'someone' }).fetcher)).rejects.toThrow('as casey-gollan');
	expect(await connectionStatus(config)).toEqual({ connected: false });
});

test('a refused token is not used again, and disconnecting forgets it', async () => {
	const { config, store } = setup();
	await finishConnect(config, back(await startConnect(config, 'b')), 'b', network().fetcher);
	await noteRefused(config);
	expect(await arenaToken(config)).toBeUndefined();
	expect(await connectionStatus(config)).toMatchObject({ connected: false, broken: { reason: 'Are.na refused the token (HTTP 401)' } });
	await disconnect(config);
	expect(store.files.size).toBe(0);
});

test('without the app or a place to keep the token there is nothing to connect', () => {
	expect(arenaOAuthConfig('https://caseyagollan.com/', bucket() as unknown as R2Bucket, '')).toBeUndefined();
	expect(arenaOAuthConfig('https://caseyagollan.com/', undefined, 'client-1')).toBeUndefined();
});
