import { describe, expect, test } from 'bun:test';
import { cachedChannelPieces, cachedPagePieces, keptPagePieces, type PieceBucket } from '../src/lib/server/table-pieces';
import { localBackend, sourcesFor } from '../src/lib/server/sources/access';
import type { Passage } from '../src/lib/table-pieces';
import type { Block } from '../src/lib/tables';
import { document, memoryIndex } from './helpers/sources';

const ESSAY = 'https://example.com/essay';
const TEXT = [
	'# On kettles',
	`A kettle is a small thing that asks for patience, and this first paragraph says so at some length so that it reads as a passage worth keeping on a table. It points to [a history of kettles](https://example.org/history) on the way.`,
	'![A copper kettle](https://images.example/copper.jpg)',
	`The second paragraph goes on about whistles and steam for long enough to be a passage of its own, with nothing to link to at all, only the sound of water coming to the boil in a quiet kitchen in the morning.`,
	`A third paragraph closes the essay by saying what kettles teach about waiting, which is that the watching does not help, and that the whistle comes when it comes, and not a moment before that.`
].join('\n\n');

function saves() {
	const index = memoryIndex();
	index.upsert([
		document({ id: 'essay', title: 'On kettles', url: ESSAY, text: TEXT, private: false }),
		document({ id: 'stub', title: 'A stub', url: 'https://example.com/stub', text: 'Too short to be the page.', private: false }),
		document({ id: 'secret', title: 'A private essay', url: 'https://example.com/secret', text: TEXT, private: true }),
		document({ id: 'channel:calm-analytics', source: 'arena', kind: 'channel', title: 'Calm Analytics', url: 'https://www.are.na/casey-gollan/calm-analytics', private: false }),
		document({ id: '1', source: 'arena', kind: 'image', title: 'A dashboard', url: 'https://www.are.na/block/1', image: 'https://images.example/dash.jpg', places: ['Calm Analytics'], private: false }),
		document({ id: '2', source: 'arena', kind: 'text', title: 'A private note', url: 'https://www.are.na/block/2', text: 'Not for others', places: ['Calm Analytics'], private: true }),
		document({ id: '3', source: 'arena', kind: 'image', title: 'Elsewhere', url: 'https://www.are.na/block/3', places: ['Another channel'], private: false })
	]);
	return localBackend(index);
}

function bucket() {
	const held = new Map<string, string>();
	const store: PieceBucket = {
		get: async (key) => (held.has(key) ? { json: async <T>() => JSON.parse(held.get(key)!) as T } : null),
		put: async (key, value) => void held.set(key, value)
	};
	return { held, store };
}

const quote = (text: string): Block => ({ kind: 'quote', url: ESSAY, title: 'An essay', excerpt: text });

describe('pieces from what the site already holds', () => {
	test('a saved page’s kept text gives its paragraphs, pictures and links, with no request', async () => {
		const owner = sourcesFor(saves(), { owner: true })!;
		const passages: Passage[] = [];
		const pieces = (await cachedPagePieces(ESSAY, owner, passages))!;
		expect(pieces.filter((piece) => piece.kind === 'quote').length).toBe(3);
		expect(pieces.find((piece) => piece.kind === 'image')?.image).toBe('https://images.example/copper.jpg');
		expect(JSON.stringify(passages)).toContain('https://example.org/history');
	});

	test('a stub, or a page that isn’t saved, is left to be read from the page', async () => {
		const owner = sourcesFor(saves(), { owner: true })!;
		expect(await cachedPagePieces('https://example.com/stub', owner)).toBeNull();
		expect(await cachedPagePieces('https://example.com/unknown', owner)).toBeNull();
	});

	test('what is private is Casey’s alone', async () => {
		const backend = saves();
		expect(await cachedPagePieces('https://example.com/secret', sourcesFor(backend, { owner: false })!)).toBeNull();
		expect((await cachedPagePieces('https://example.com/secret', sourcesFor(backend, { owner: true })!))!.length).toBeGreaterThan(0);
		const address = 'https://are.na/casey-gollan/calm-analytics';
		expect((await cachedChannelPieces(address, sourcesFor(backend, { owner: true })!))!.map((block) => block.title).sort()).toEqual(['A dashboard', 'A private note']);
		// Anyone else isn't told where things are kept, so the channel is read from Are.na, which shows them only what is public.
		expect(await cachedChannelPieces(address, sourcesFor(backend, { owner: false })!)).toBeNull();
	});

	test('a channel the site doesn’t keep is left to Are.na', async () => {
		expect(await cachedChannelPieces('https://www.are.na/someone/else', sourcesFor(saves(), { owner: true })!)).toBeNull();
	});
});

describe('a page is asked for only when nothing is kept', () => {
	test('saves first, and the page is never asked', async () => {
		let asked = 0;
		const { held, store } = bucket();
		const answer = await keptPagePieces(ESSAY, { sources: sourcesFor(saves(), { owner: true }), bucket: store, read: async () => { asked++; return []; } });
		expect(answer.from).toBe('saves');
		expect(asked).toBe(0);
		// Casey's saves are never copied out into the bucket.
		expect(held.size).toBe(0);
	});

	test('a page read once is kept, and not asked for again until its time is up', async () => {
		let asked = 0;
		const { store } = bucket();
		const read = async (passages: Passage[]) => { asked++; passages.push({ text: 'A passage', links: [] } as unknown as Passage); return [quote(`Read ${asked}`)]; };
		const first = await keptPagePieces(ESSAY, { bucket: store, read, now: 0 });
		const second = await keptPagePieces(ESSAY, { bucket: store, read, now: 86_400_000 });
		expect([first.from, second.from, asked]).toEqual(['page', 'kept', 1]);
		expect(second.pieces[0].excerpt).toBe('Read 1');
		expect(second.passages.length).toBe(1);
		const later = await keptPagePieces(ESSAY, { bucket: store, read, now: 40 * 86_400_000 });
		expect([later.from, asked, later.pieces[0].excerpt]).toEqual(['page', 2, 'Read 2']);
	});

	test('an old read is still used when the page can’t be reached, and nothing empty is kept', async () => {
		const { held, store } = bucket();
		await keptPagePieces(ESSAY, { bucket: store, read: async () => [quote('Kept')], now: 0 });
		const failed = await keptPagePieces(ESSAY, { bucket: store, read: async () => { throw new Error('down'); }, now: 40 * 86_400_000 });
		expect([failed.from, failed.pieces[0].excerpt]).toEqual(['kept', 'Kept']);
		const other = 'https://example.com/empty';
		expect((await keptPagePieces(other, { bucket: store, read: async () => [] })).pieces).toEqual([]);
		expect(held.size).toBe(1);
		await expect(keptPagePieces(other, { bucket: store, read: async () => { throw new Error('down'); } })).rejects.toThrow('down');
	});
});
