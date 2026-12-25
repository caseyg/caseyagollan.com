import { describe, expect, test } from 'bun:test';
import { readableMarkdown } from '../src/lib/server/site-tools/fetch-page';
import { callMicropubTool, handleMcpHttp, handleMcpMessage, micropubMcpClient, MICROPUB_TOOLS, type MicropubCall } from '../src/lib/server/site-tools/micropub-mcp';
import { agentSearchDocument, daysBefore, findDocuments, loadAgentIndex, localDate, searchDocuments } from '../src/lib/server/site-tools/site-search';
import { siteTools, type SiteTool } from '../src/lib/server/site-tools/tools';


describe('site search for the agent', () => {
	const docs = [
		agentSearchDocument('/2026/11/14/threads/', 'Syndication threads over Micropub', 'article', { date: '2026-11-14T10:00:00Z', tags: 'indieweb, micropub' }, '<h1>Syndication threads over Micropub</h1><p>A post can carry its social copy as a reply chain.</p>'),
		agentSearchDocument('/library/9780262', 'Ours to Hack and to Own', 'book', { year: '2017', tags: 'cooperatives' }, '<h1>Ours to Hack and to Own</h1><p>Platform cooperativism &amp; the internet.</p>'),
		agentSearchDocument('/wiki/indieweb', 'IndieWeb', 'wiki', {}, '<h1>IndieWeb</h1><p>Own your data. Micropub, Webmention.</p>')
	];

	test('documents are plain text without the repeated title', () => {
		expect(docs[0].x).toBe('A post can carry its social copy as a reply chain.');
		expect(docs[0].d).toBe('2026-11-14');
		expect(docs[1].x).toContain('Platform cooperativism & the internet');
	});

	test('title matches rank first and every word must match', () => {
		const results = searchDocuments(docs, 'micropub');
		expect(results.map((result) => result.url)).toEqual(['/2026/11/14/threads/', '/wiki/indieweb']);
		expect(searchDocuments(docs, 'micropub cooperatives')).toEqual([]);
		expect(searchDocuments(docs, 'cooperativism', { type: 'book' })[0].title).toBe('Ours to Hack and to Own');
		expect(searchDocuments(docs, 'cooperativism', { type: 'wiki' })).toEqual([]);
	});
});

describe('fetch_page Markdown', () => {
	test('keeps structure and text it has no Markdown for', () => {
		const markdown = readableMarkdown('<h2>Title</h2><p>Some <strong>bold</strong> and <a href="/x">a link</a>.</p><ul><li>One</li><li>Two</li></ul><table><tr><th>A</th></tr><tr><td>1</td></tr></table><script>bad()</script><custom-tag>kept</custom-tag>', 'https://example.com/page');
		expect(markdown).toContain('## Title');
		expect(markdown).toContain('Some **bold** and [a link](https://example.com/x).');
		expect(markdown).toContain('- One\n- Two');
		expect(markdown).toContain('| A |');
		expect(markdown).toContain('kept');
		expect(markdown).not.toContain('bad()');
	});
});

describe('the Micropub MCP bridge', () => {
	const calls: { query: string; body?: unknown }[] = [];
	const call: MicropubCall = async (query, init) => {
		calls.push({ query, body: init?.body ? JSON.parse(String(init.body)) : undefined });
		if (query === '?q=config') return Response.json({ 'post-types': [{ type: 'note' }] });
		return new Response(null, { status: 202, headers: { location: 'https://caseyagollan.com/2026/11/18/x/' } });
	};

	test('initialize and list tools over JSON-RPC', async () => {
		const init = await handleMcpMessage(call, { jsonrpc: '2.0', id: 1, method: 'initialize', params: {} });
		expect((init?.result as { serverInfo: { name: string } }).serverInfo.name).toBe('caseyagollan-micropub');
		const list = await handleMcpMessage(call, { jsonrpc: '2.0', id: 2, method: 'tools/list' });
		expect((list?.result as { tools: unknown[] }).tools.length).toBe(MICROPUB_TOOLS.length);
		expect(await handleMcpMessage(call, { jsonrpc: '2.0', method: 'notifications/initialized' })).toBeUndefined();
		expect((await handleMcpMessage(call, { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'delete_everything' } }))?.error).toBeTruthy();
	});

	test('new posts are drafts unless asked to publish', async () => {
		calls.length = 0;
		const result = await callMicropubTool(call, 'micropub_create_post', { content: 'Hello **world**', category: ['test'] });
		expect(result.isError).toBeUndefined();
		expect(result.content[0].text).toContain('Location: https://caseyagollan.com/2026/11/18/x/');
		expect(calls[0].body).toEqual({ type: ['h-entry'], properties: { content: ['Hello **world**'], category: ['test'], 'post-status': ['draft'] } });
		await callMicropubTool(call, 'micropub_create_post', { content: 'Out now', post_status: 'published' });
		expect((calls[1].body as { properties: Record<string, string[]> }).properties['post-status']).toEqual(['published']);
		expect((await callMicropubTool(call, 'micropub_create_post', {})).isError).toBe(true);
	});

	test('the in-process client speaks the same protocol', async () => {
		const client = micropubMcpClient(call);
		expect((await client.tools()).map((tool) => tool.name)).toContain('micropub_update_post');
		expect((await client.call('micropub_config', {})).text).toContain('post-types');
	});

	test('the HTTP transport wants an IndieAuth token and passes nothing else', async () => {
		const unauthorized = await handleMcpHttp(new Request('https://caseyagollan.com/micropub/mcp', { method: 'POST', body: '{}' }), call);
		expect(unauthorized.status).toBe(401);
		const ok = await handleMcpHttp(new Request('https://caseyagollan.com/micropub/mcp', { method: 'POST', headers: { authorization: 'Bearer t', 'content-type': 'application/json' }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping' }) }), call);
		expect(await ok.json()).toEqual({ jsonrpc: '2.0', id: 1, result: {} });
	});
});

describe('search_site finds and browses', () => {
	const doc = (url: string, type: string, date: string | undefined, text: string, tags = '') => agentSearchDocument(url, `${type} ${date ?? ''}`.trim(), type, { ...(date ? { date } : {}), tags }, `<p>${text}</p>`);
	const docs = [
		doc('/2026/11/24/like-a/', 'like', '2026-11-24', 'A liked post about paperwork'),
		doc('/2026/11/23/like-b/', 'like', '2026-11-23', 'Another liked post'),
		doc('/2026/11/20/repost/', 'repost', '2026-11-20', 'A reposted post'),
		doc('/2026/11/17/writing-again/', 'note', '2026-11-17', 'Writing and sharing a bit again here', 'indieweb'),
		doc('/2026/11/17/photo/', 'photo', '2026-11-17', 'A photo of a letter'),
		doc('/2026/10/02/older/', 'article', '2026-10-02', 'An older article about paperwork', 'indieweb, micropub'),
		doc('/library/1', 'book', undefined, 'A book about paperwork'),
		doc('/wiki/tools', 'wiki', undefined, 'Calm tools')
	];

	test('without words it lists a range by date, own posts first, with a count of each kind', () => {
		const found = findDocuments(docs, { since: '2026-11-15' });
		expect(found.total).toBe(5);
		expect(found.by_type).toEqual({ like: 2, repost: 1, note: 1, photo: 1 });
		expect(found.results.map((result) => result.type)).toEqual(['note', 'photo', 'like', 'like', 'repost']);
		expect(found.results[0]).toMatchObject({ url: '/2026/11/17/writing-again/', date: '2026-11-17', text: 'Writing and sharing a bit again here' });
	});

	test('a week of only likes still says when Casey last posted', () => {
		const found = findDocuments(docs, { since: '2026-11-18' });
		expect(found.by_type).toEqual({ like: 2, repost: 1 });
		expect(found.note).toContain('None of Casey’s own posts fall in these dates');
		expect(found.note).toContain('/2026/11/17/writing-again/');
		// Asking only for likes isn't asking about Casey's own posts.
		expect(findDocuments(docs, { since: '2026-11-18', type: 'like' }).note).toBeUndefined();
	});

	test('`post` means Casey’s own posts; dates leave out what has none', () => {
		expect(findDocuments(docs, { type: 'post' }).results.map((result) => result.type)).toEqual(['note', 'photo', 'article']);
		expect(findDocuments(docs, { type: 'notes' }).total).toBe(1);
		expect(findDocuments(docs, { until: '2026-10-31' }).results.map((result) => result.url)).toEqual(['/2026/10/02/older/']);
		expect(findDocuments(docs, { tag: 'Micropub' }).total).toBe(1);
	});

	test('with words it searches within the range and counts every match', () => {
		const found = findDocuments(docs, { query: 'paperwork' });
		expect(found.total).toBe(3);
		expect(found.by_type).toEqual({ like: 1, article: 1, book: 1 });
		expect(findDocuments(docs, { query: 'paperwork', since: '2026-11-01' }).results.map((result) => result.url)).toEqual(['/2026/11/24/like-a/']);
		expect(findDocuments(docs, { query: 'nothing here' })).toMatchObject({ total: 0, results: [] });
		expect(findDocuments(docs, { query: 'paperwork', limit: 1 }).note).toContain('Showing 1 of 3');
	});

	test('an Are.na channel says it is one', () => {
		const channel = agentSearchDocument('https://www.are.na/casey-gollan/calm', 'Calm', 'arena', { date: '2026-11-23', kind: 'channel' }, '<p>Research</p>');
		expect(channel.k).toBe('channel');
		expect(findDocuments([channel], { query: 'calm' }).results[0]).toMatchObject({ type: 'arena', kind: 'channel' });
		expect(findDocuments([channel], { query: 'calm' }).note).toContain('everything that matched');
		expect(docs.every((one) => one.k === undefined)).toBe(true);
	});

	test('dates are the site’s own days', () => {
		expect(localDate(new Date('2026-11-26T03:30:00Z'), 'America/New_York')).toBe('2026-11-25');
		expect(daysBefore('2026-11-25', 7)).toBe('2026-11-18');
		expect(daysBefore('2026-03-01', 1)).toBe('2026-02-28');
	});
});

test('each place the index is read from keeps its own copy', async () => {
	const from = (url: string) => ({ fetch: async () => Response.json([{ u: url, t: 'One', y: 'note', x: 'Words' }]) });
	const first = from('/first/'), second = from('/second/');
	expect((await loadAgentIndex(first, 'https://caseyagollan.com/'))[0].u).toBe('/first/');
	expect((await loadAgentIndex(second, 'https://caseyagollan.com/'))[0].u).toBe('/second/');
	// And the first is still answered from its own copy, without asking again.
	first.fetch = async () => new Response('', { status: 500 });
	expect((await loadAgentIndex(first, 'https://caseyagollan.com/'))[0].u).toBe('/first/');
});

describe('the site’s tools', () => {
	const index = [
		agentSearchDocument('/2026/11/24/like-a/', 'Post by Someone', 'like', { date: '2026-11-24' }, '<p>A liked post</p>'),
		agentSearchDocument('/2026/11/17/writing-again/', 'Note · 2026-11-17', 'note', { date: '2026-11-17' }, '<p>Writing again</p>')
	];
	const long = `<html><head><title>Long</title></head><body><article><h1>Long</h1>${Array.from({ length: 400 }, (_, n) => `<p>Paragraph ${n} of a long page, with enough words in it to take up some room.</p>`).join('')}</article></body></html>`;
	const assets = { fetch: async (request: Request) => {
		const path = new URL(request.url).pathname;
		if (path === '/pagefind/agent-index.json') return Response.json(index);
		if (path === '/long/') return new Response(long, { headers: { 'content-type': 'text/html' } });
		return new Response('<html><head><title>Here</title></head><body><article><h1>Here</h1><p>The page Casey is on.</p></article></body></html>', { headers: { 'content-type': 'text/html' } });
	} } as unknown as Fetcher;
	const out = async (tool: SiteTool, args: unknown) => ((await tool.execute(args)).output[0] as { text: string }).text;

	function setup(options: { micropub?: MicropubCall } = {}) {
		const tools = siteTools({ env: { ASSETS: assets } as never, origin: () => 'https://caseyagollan.com/', micropub: options.micropub, now: () => new Date('2026-11-25T20:00:00Z') });
		const tool = (name: string) => tools.find((one) => one.name === name)!;
		return { tools, tool };
	}

	test('there are few of them, each described briefly', async () => {
		const { tools } = setup({ micropub: async () => Response.json({}) });
		expect(tools.map((tool) => tool.name)).toEqual(['search_site', 'fetch_page', 'view_image', 'my_saves', 'micropub_list_posts', 'micropub_get_post', 'micropub_create_post', 'micropub_update_post']);
		for (const tool of tools) expect(tool.description.length).toBeLessThan(700);
		expect(JSON.stringify(tools.map(({ name, description, parameters }) => ({ name, description, parameters }))).length).toBeLessThan(9_000);
	});

	test('search_site lists the last days without words', async () => {
		const { tool } = setup();
		const found = JSON.parse(await out(tool('search_site'), { days: 7 }));
		expect(found).toMatchObject({ dates: '2026-11-18 to 2026-11-25', total: 1, by_type: { like: 1 } });
		expect(found.results[0].url).toBe('https://caseyagollan.com/2026/11/24/like-a/');
		expect(found.note).toContain('https://caseyagollan.com/2026/11/17/writing-again/'.replace('https://caseyagollan.com', ''));
	});

	test('fetch_page reads long pages a part at a time', async () => {
		const { tool } = setup();
		expect(await out(tool('fetch_page'), { url: '/here/' })).toContain('The page Casey is on.');
		const first = await out(tool('fetch_page'), { url: '/long/' });
		expect(first.length).toBeLessThan(8_600);
		const next = Number(/from=(\d+)/.exec(first)?.[1]);
		expect(next).toBe(8_000);
		const second = await out(tool('fetch_page'), { url: '/long/', from: next });
		expect(second).toContain('[Continuing from character 8000.]');
		expect(second).not.toContain('Paragraph 0 of');
	});

	test('the post list is a line per post, and looks back for drafts itself', async () => {
		const asked: string[] = [];
		const post = (n: number, draft = false) => ({ type: ['h-entry'], properties: { url: [`https://caseyagollan.com/2026/11/${String(n).padStart(2, '0')}/p/`], published: [`2026-11-${String(n).padStart(2, '0')}T10:00:00-05:00`], content: ['x'.repeat(5000)], ...(draft ? { 'post-status': ['draft'] } : {}) } });
		const micropub: MicropubCall = async (query) => {
			asked.push(query);
			const after = new URLSearchParams(query.slice(1)).get('after');
			return Response.json(after ? { items: [post(2, true)] } : { items: [post(20), post(19)], paging: { after: 'next' } });
		};
		const { tool } = setup({ micropub });
		const listed = JSON.parse(await out(tool('micropub_list_posts'), {}));
		expect(listed.posts).toHaveLength(2);
		expect(listed.posts[0]).toEqual({ url: 'https://caseyagollan.com/2026/11/20/p/', status: 'published', type: 'note', date: '2026-11-20', text: `${'x'.repeat(160)}…` });
		expect(asked[0]).toContain('properties%5B%5D=content');
		const drafts = JSON.parse(await out(tool('micropub_list_posts'), { drafts_only: true }));
		expect(drafts.posts.map((line: { status: string }) => line.status)).toEqual(['draft']);
		expect(drafts.looked_through).toBe('the 3 newest posts, back to 2026-11-02');
		expect(asked.at(-1)).toContain('after=next');
	});

});
