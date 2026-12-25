import { describe, expect, test } from 'bun:test';
import { siteTools } from '../src/lib/server/site-tools/tools';
import { localBackend } from '../src/lib/server/sources/access';
import { document, memoryIndex } from './helpers/sources';

const NOW = '2026-11-27T12:00:00.000Z';

function filled() {
	const index = memoryIndex();
	index.upsert([
		document({ id: 'kettles', title: 'On kettles', url: 'https://example.com/kettles', text: `Kettles whistle. ${'The quiet machine boils water. '.repeat(30)} The secret ending mentions marmalade.`, tags: ['tea'], places: ['Archive'], created: '2026-11-25T10:00:00.000Z', image: 'https://example.com/kettle.jpg', ref: 'readwise:document:kettles' }),
		document({ id: 'old', title: 'An old piece on kettles', text: 'Kettles of long ago.', created: '2025-01-05T10:00:00.000Z' }),
		document({ id: 'b1', source: 'arena', kind: 'image', title: 'A private kettle picture', url: 'https://www.are.na/block/1', private: true, places: ['Kitchen'], created: '2026-11-26T10:00:00.000Z' })
	], NOW);
	index.upsertHighlights([{ id: 'h1', parent: 'kettles', text: 'The kettle is the calmest machine.' }], 'readwise');
	for (const source of ['readwise', 'raindrop', 'arena']) index.setState(`sync:${source}`, { finished: NOW, since: NOW });
	return index;
}

function tools(options: { cached?: boolean; asked?: string[] } = {}) {
	const index = filled();
	const savesFetch = (async (input: RequestInfo | URL) => { options.asked?.push(String(input)); return Response.json({ results: [], items: [], data: [] }); }) as typeof fetch;
	const list = siteTools({
		env: { READWISE_ACCESS_TOKEN: 'token' } as never, origin: () => 'https://caseyagollan.com/',
		savesFetch, now: () => new Date(NOW), sources: () => (options.cached === false ? null : localBackend(index, { READWISE_ACCESS_TOKEN: 'token', RAINDROP_TOKEN: 'token' }))
	});
	const tool = (name: string) => list.find((one) => one.name === name)!;
	const call = async (name: string, args: Record<string, unknown>) => { const result = await tool(name).execute(args); return { text: result.output.map((part) => ('text' in part ? part.text : '')).join('') }; };
	return { call };
}

describe('my_saves over the site’s own copy', () => {
	test('one call searches every source, whole texts and highlights included, without asking any service', async () => {
		const asked: string[] = [];
		const { call } = tools({ asked });
		const found = JSON.parse((await call('my_saves', { query: 'kettles' })).text);
		expect(found.items.map((item: { id: string }) => item.id).sort()).toEqual(['arena:b1', 'readwise:kettles', 'readwise:old']);
		const deep = JSON.parse((await call('my_saves', { query: 'calmest machine' })).text);
		expect(deep.items[0]).toMatchObject({ id: 'readwise:kettles', source: 'Readwise', url: 'https://example.com/kettles' });
		expect(asked).toEqual([]);
	});

	test('by date with no query, by source, and one item whole', async () => {
		const { call } = tools();
		const week = JSON.parse((await call('my_saves', { days: 7 })).text);
		expect(week.items.map((item: { id: string }) => item.id)).toEqual(['arena:b1', 'readwise:kettles']);
		expect(week.items[0].private).toBe(true);
		const readwise = JSON.parse((await call('my_saves', { days: 7, source: 'readwise' })).text);
		expect(readwise.items.map((item: { id: string }) => item.id)).toEqual(['readwise:kettles']);
		const whole = (await call('my_saves', { item: 'readwise:kettles' })).text;
		expect(whole).toContain('marmalade');
		expect(whole).toContain('The kettle is the calmest machine.');
	});

	test('without the copy it asks the service, as before', async () => {
		const asked: string[] = [];
		const { call } = tools({ cached: false, asked });
		await call('my_saves', { source: 'readwise', query: 'kettles' });
		expect(asked.some((url) => url.startsWith('https://readwise.io/'))).toBe(true);
	});
});
