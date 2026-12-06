import { describe, expect, test } from 'bun:test';
import { answerMcp, MCP_VERSIONS, mcpUnauthorized, serveMcp } from '../src/lib/server/mcp/server';
import { handleSiteMcp, siteMcpServer } from '../src/lib/server/mcp/site';
import { chatExtension } from '../src/lib/server/chat/tools';

const ORIGIN = 'https://caseyagollan.com';
const INDEX = [
	{ u: '/2026/11/01/hello/', t: 'Hello tables', y: 'note', d: '2026-11-01', x: 'A note about tables and canvases.' },
	{ u: '/library/book/', t: 'A Book', y: 'book', x: 'About reading.' }
];
function fixture(micropub?: ((query: string, init?: RequestInit) => Promise<Response>) | null) {
	const env = {
		ASSETS: { fetch: async (request: Request | string) => new URL(typeof request === 'string' ? request : request.url).pathname === '/pagefind/agent-index.json' ? Response.json(INDEX) : new Response('', { status: 404 }) }
	};
	const asked: string[] = [];
	const server = siteMcpServer({
		env: env as never, origin: ORIGIN, now: () => new Date('2026-11-25T20:00:00Z'),
		micropub: micropub ?? (async (query: string) => { asked.push(query); return Response.json({ items: [] }); })
	});
	const call = async (name: string, args: Record<string, unknown> = {}) =>
		((await answerMcp(server, { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }))!.result as { content: { type: string; text?: string }[]; isError?: boolean; structuredContent?: Record<string, any> });
	return { server, call, asked };
}

describe('the MCP transport', () => {
	test('initialize answers in the version asked for, or the newest it knows', async () => {
		const { server } = fixture();
		const init = async (protocolVersion: string) => ((await answerMcp(server, { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion } }))!.result as { protocolVersion: string; serverInfo: { name: string }; instructions: string });
		expect((await init('2025-06-18')).protocolVersion).toBe('2025-06-18');
		expect((await init('1999-01-01')).protocolVersion).toBe(MCP_VERSIONS[0]);
		expect((await init('2025-06-18')).serverInfo.name).toBe('caseyagollan');
	});

	test('notifications get 202 and no body; other methods are refused', async () => {
		const { server } = fixture();
		const post = (body: unknown) => serveMcp(new Request(`${ORIGIN}/mcp`, { method: 'POST', body: JSON.stringify(body) }), server);
		expect((await post({ jsonrpc: '2.0', method: 'notifications/initialized' })).status).toBe(202);
		expect((await serveMcp(new Request(`${ORIGIN}/mcp`), server)).status).toBe(405);
		expect(((await (await post({ jsonrpc: '2.0', id: 2, method: 'prompts/list' })).json()) as { error: { code: number } }).error.code).toBe(-32601);
	});

	test('a caller without a token is told where the sign-in metadata is', async () => {
		const response = mcpUnauthorized(`${ORIGIN}/.well-known/oauth-protected-resource/mcp`);
		expect(response.status).toBe(401);
		expect(response.headers.get('www-authenticate')).toBe(`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`);
		const scope = mcpUnauthorized('https://x/meta', { error: 'insufficient_scope', scope: 'read', status: 403 });
		expect(scope.status).toBe(403);
		expect(scope.headers.get('www-authenticate')).toContain('error="insufficient_scope", scope="read"');
	});
});

describe('who may call /mcp', () => {
	const tokens: Record<string, { active: boolean; scope?: string }> = { reader: { active: true, scope: 'read draft' }, login: { active: true, scope: 'profile' } };
	const ask = (token?: string, method = 'POST') => handleSiteMcp(
		new Request(`${ORIGIN}/mcp`, { method, headers: token ? { authorization: `Bearer ${token}` } : {}, ...(method === 'POST' ? { body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }) } : {}) }),
		{ origin: ORIGIN, introspect: async (token) => tokens[token] ?? { active: false }, server: () => fixture().server }
	);

	test('no token, a dead token and a token without read are each turned away with the sign-in pointer', async () => {
		const none = await ask();
		expect(none.status).toBe(401);
		expect(none.headers.get('www-authenticate')).toBe(`Bearer resource_metadata="${ORIGIN}/.well-known/oauth-protected-resource/mcp"`);
		const dead = await ask('gone');
		expect(dead.status).toBe(401);
		expect(dead.headers.get('www-authenticate')).toContain('error="invalid_token"');
		// A token another site got for signing Casey in reads nothing here.
		const login = await ask('login');
		expect(login.status).toBe(403);
		expect(login.headers.get('www-authenticate')).toContain('scope="read"');
		expect((await ask(undefined, 'OPTIONS')).status).toBe(204);
	});

	test('a token Casey approved with read gets the tools', async () => {
		const response = await ask('reader');
		expect(response.status).toBe(200);
		expect(((await response.json()) as { result: { tools: unknown[] } }).result.tools.length).toBe(8);
	});
});

describe('the site’s tools over MCP', () => {
	test('offers the chat’s own tools, unchanged, and nothing about tables', async () => {
		const { server } = fixture();
		const names = server.tools.map((tool) => tool.name);
		expect(names).toEqual(['search_site', 'fetch_page', 'view_image', 'my_saves', 'micropub_list_posts', 'micropub_get_post', 'micropub_create_post', 'micropub_update_post']);
		const chat = chatExtension({ env: {} as never, origin: () => ORIGIN, micropub: async () => Response.json({}), thread: { navigate: async () => false } }).tools!;
		for (const tool of server.tools) {
			const same = chat.find((one) => one.name === tool.name)!;
			expect(tool.description).toBe(same.description);
			expect(tool.inputSchema.properties).toEqual((same.parameters as { properties: Record<string, unknown> }).properties);
		}
		const listed = (await answerMcp(server, { jsonrpc: '2.0', id: 1, method: 'tools/list' }))!.result as { tools: Record<string, unknown>[] };
		expect(listed.tools.every((tool) => !('call' in tool) && typeof tool.title === 'string')).toBe(true);
		expect(listed.tools.find((tool) => tool.name === 'micropub_create_post')!.annotations).toEqual({ readOnlyHint: false, destructiveHint: false });
		expect((await answerMcp(server, { jsonrpc: '2.0', id: 2, method: 'resources/list', params: {} }))?.result ?? { resources: [] }).toEqual({ resources: [] });
	});

	test('search_site searches the site’s index', async () => {
		const found = JSON.parse((await fixture().call('search_site', { query: 'tables' })).content[0].text!);
		expect(found.results[0]).toMatchObject({ url: `${ORIGIN}/2026/11/01/hello/`, title: 'Hello tables' });
	});

	test('posts go through Micropub as the caller, and its refusal is the answer', async () => {
		const { call, asked } = fixture();
		await call('micropub_list_posts', { limit: 3 });
		expect(asked[0]).toContain('q=source');
		const refused = fixture(async () => Response.json({ error: 'insufficient_scope', error_description: 'Requires create scope' }, { status: 403 }));
		const result = await refused.call('micropub_create_post', { content: 'Hello' });
		expect(result.isError).toBe(true);
		expect(result.content[0].text).toContain('permission');
	});
});
