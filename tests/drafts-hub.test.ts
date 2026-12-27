import { describe, expect, test } from 'bun:test';
import * as Automerge from '@automerge/automerge';
import { createDraftStore } from '../src/lib/server/publishing/composer';
import { createHubDraftStore, fileKey, hubClient, type DraftDoc } from '../src/lib/server/publishing/drafts-hub';
import { combineStoredDrafts, previewCombine } from '../src/lib/server/publishing/draft-combine';
import { DraftRoom, markdown, path, summary, type RoomStorage } from './fixtures/otso-drafts-hub/room';

const b64 = (value: string) => btoa(Array.from(new TextEncoder().encode(value), byte => String.fromCharCode(byte)).join(''));
const unb64 = (value: string) => new TextDecoder().decode(Uint8Array.from(atob(value), char => char.charCodeAt(0)));

/** The hub's HTTP API over its own `DraftRoom`, one per draft, as its Durable Objects run it. */
function fakeHub(token = 'site-token') {
	const rooms = new Map<string, DraftRoom>();
	const requests: string[] = [];
	const memory = (): RoomStorage => {
		const data = new Map<string, Uint8Array>();
		return { get: async key => data.get(key), put: async (key, value) => { data.set(key, value); }, delete: async keys => { for (const key of keys) data.delete(key); }, list: async prefix => [...data.keys()].filter(key => key.startsWith(prefix)) };
	};
	const room = async (id: string) => {
		let found = rooms.get(id);
		if (!found) { found = new DraftRoom(id, memory()); await found.load(); rooms.set(id, found); }
		return found;
	};
	const fetch = async (request: Request): Promise<Response> => {
		const url = new URL(request.url);
		requests.push(`${request.method} ${url.pathname}`);
		if (url.origin !== 'https://drafts.example') throw new Error(`Unexpected request to ${url}`);
		if (request.headers.get('Authorization') !== `Bearer ${token}`) return new Response(null, { status: 401 });
		const parts = url.pathname.split('/').filter(Boolean);
		if (parts.length === 2) return Response.json({ drafts: [...rooms.values()].filter(item => item.exists).map(item => summary(item.doc, item.id)) });
		const draft = await room(parts[2]!);
		if (request.method === 'GET') {
			if (!draft.exists) return new Response('No such draft', { status: 404 });
			return request.headers.get('Accept')?.includes('octet-stream') ? new Response(draft.save() as Uint8Array<ArrayBuffer>) : new Response(markdown(draft.doc, draft.id));
		}
		if (request.method === 'POST') { await draft.merge(new Uint8Array(await request.arrayBuffer())); return new Response(draft.save() as Uint8Array<ArrayBuffer>); }
		if (request.method === 'DELETE') { if (!draft.exists) return new Response(null, { status: 404 }); await draft.remove(); return new Response(null, { status: 204 }); }
		return new Response(null, { status: 405 });
	};
	/** Another device's edit, made the way the Otso apps make it. */
	const edit = async (id: string, change: (doc: DraftDoc) => void) => {
		const draft = await room(id);
		const theirs = Automerge.change(Automerge.clone(draft.doc), { message: 'Edit on a phone' }, change);
		await draft.merge(Automerge.save(theirs));
	};
	return { rooms, requests, fetch, edit, room };
}

function fakeRepo() {
	const files = new Map<string, { content: string; sha: string }>();
	let n = 0;
	const fetcher = async (url: string, init: RequestInit) => {
		if (!url.startsWith('https://api.github.com/repos/caseyg/caseyagollan-drafts')) throw new Error(`Unexpected request to ${url}`);
		if (new URL(url).pathname.endsWith('/commits')) return Response.json([]);
		const target = new URL(url).pathname.split('/contents/')[1];
		if (target === 'drafts' && (init.method ?? 'GET') === 'GET') return Response.json([...files.keys()].map(key => ({ type: 'file', name: key.slice(7) })));
		const body = init.body ? JSON.parse(init.body as string) : {};
		const found = files.get(target!);
		if (init.method === 'PUT') { const sha = `sha-${++n}`; files.set(target!, { content: unb64(body.content), sha }); return Response.json({ content: { sha } }); }
		if (init.method === 'DELETE') { if (!found || body.sha !== found.sha) return new Response(null, { status: 409 }); files.delete(target!); return Response.json({}); }
		return found ? Response.json({ sha: found.sha, encoding: 'base64', content: b64(found.content) }) : new Response(null, { status: 404 });
	};
	return { files, fetcher };
}

function setup(now = '2026-12-15T16:00:00Z') {
	const hub = fakeHub(), repo = fakeRepo();
	let ids = 0;
	const github = createDraftStore({ owner: 'caseyg', repo: 'caseyagollan-drafts', branch: 'main', token: 'd' }, { fetcher: repo.fetcher, now: () => new Date(now) });
	const client = hubClient({ url: 'https://drafts.example/', fetch: hub.fetch, token: async () => 'site-token' });
	const store = createHubDraftStore(client, github, { now: () => new Date(now), uuid: () => `0000000${++ids}-1111-4222-8333-444455556666` });
	return { hub, repo, store };
}

describe('drafts on the Otso drafts hub', () => {
	test('a draft sits in the own order where a device moved it, else where it was made', async () => {
		const { hub, store } = setup();
		const first = await store.save('note', { content: 'First', format: 'markdown' });
		const second = await store.save('note', { content: 'Second', format: 'markdown' });
		await hub.edit(second.id, doc => { doc.position = 5; });
		const lines = await store.list();
		expect(lines.find(line => line.id === first.id)?.position).toBe(Date.parse('2026-12-15T16:00:00Z'));
		expect(lines.find(line => line.id === second.id)?.position).toBe(5);
		expect((await store.summary(second.id.toLowerCase()))?.position).toBe(5);
	});

	test('moving a draft writes its position alone, the way the apps do', async () => {
		const { hub, store } = setup();
		const saved = await store.save('note', { content: 'Somewhere', format: 'markdown', category: 'later' });
		const before = (await hub.room(saved.id)).doc;
		await store.place({ [saved.id.toLowerCase()]: 1234.5, 'not-a-draft': 3 });
		const doc = (await hub.room(saved.id)).doc as DraftDoc;
		expect(doc.position).toBe(1234.5);
		expect(doc.modified).toBe(before.modified);
		expect(String(doc.body)).toBe('Somewhere');
		expect(await store.summary(saved.id)).toEqual({ id: saved.id, kind: 'note', title: 'Somewhere', updated: '2026-12-15T16:00:00.000Z', tags: ['later'], position: 1234.5 });
		// A whole number is still written as a float, as the apps write it.
		await store.place({ [saved.id]: 2000 });
		expect(((await hub.room(saved.id)).doc as DraftDoc).position).toBe(2000);
	});

	test('one draft added to another keeps the first’s place and deletes the second', async () => {
		const { hub, store } = setup();
		const first = await store.save('article', { name: 'One', content: 'First', category: 'a', format: 'markdown' });
		const second = await store.save('article', { name: 'Two', content: 'Second', category: 'b', format: 'markdown' });
		await store.place({ [first.id]: 42 });
		await hub.edit(second.id, doc => { doc.meta!.custom = 'kept'; });
		expect(await previewCombine(store, first.id, second.id)).toEqual({ kind: 'article', title: 'One / Two', tags: ['a', 'b'], notes: [] });
		// Titles written in the series editor and not saved yet.
		expect((await previewCombine(store, first.id, second.id, { into: 'Uno' })).title).toBe('Uno / Two');
		expect(await store.list()).toHaveLength(2);
		expect(await combineStoredDrafts(store, first.id, second.id)).toMatchObject({ id: first.id, into: first.id, from: second.id, kept: false });
		expect(await store.list()).toMatchObject([{ id: first.id, title: 'One / Two', tags: ['a', 'b'], position: 42 }]);
		expect((await store.read(first.id))!.draft).toMatchObject({ fields: { content: 'First\n\nSecond' }, extra: { custom: 'kept' } });
		expect(await store.read(second.id)).toBeNull();
		await expect(combineStoredDrafts(store, first.id, second.id)).rejects.toThrow('deleted elsewhere');
		await expect(combineStoredDrafts(store, first.id, first.id)).rejects.toThrow('itself');
		expect(await store.list()).toHaveLength(1);
	});

	test('a deleted draft has no line and is not moved', async () => {
		const { hub, store } = setup();
		const saved = await store.save('note', { content: 'Gone', format: 'markdown' });
		await hub.edit(saved.id, doc => { doc.deleted = true; });
		expect(await store.summary(saved.id)).toBeNull();
		await store.place({ [saved.id]: 99 });
		expect(((await hub.room(saved.id)).doc as DraftDoc).position).toBeUndefined();
	});

	test('a new draft is a hub document laid out as the apps lay it out', async () => {
		const { hub, store } = setup();
		const saved = await store.save('article', { name: 'Unfinished Thoughts', content: 'Half a thought', category: 'one, two', format: 'markdown', 'syndicate-to': ['https://caseyagollan.com/syndication/mastodon'] });
		expect(saved.id).toBe('00000001-1111-4222-8333-444455556666');
		const room = hub.rooms.get(saved.id)!;
		expect(String(room.doc.id)).toBe(saved.id);
		expect(room.doc.id).toBeInstanceOf(Automerge.ImmutableString);
		expect(room.doc.type).toBeInstanceOf(Automerge.ImmutableString);
		expect(typeof room.doc.title).toBe('string');
		expect(typeof room.doc.body).toBe('string');
		expect(room.doc.created).toBe(Date.parse('2026-12-15T16:00:00Z'));
		expect(room.doc.deleted).toBe(false);
		// The hub's own snapshot of it: the apps' Markdown and file name.
		expect(path(room.doc, room.id, 'drafts')).toBe('drafts/unfinished-thoughts-00000001.md');
		expect(markdown(room.doc, room.id)).toBe('---\ntype: article\ntitle: "Unfinished Thoughts"\ntags: ["one", "two"]\nsyndicate-to: ["https://caseyagollan.com/syndication/mastodon"]\nfields:\n  "p3k-content-type": "text/markdown"\n---\n\nHalf a thought\n');
		expect(await store.list()).toEqual([{ id: saved.id, kind: 'article', title: 'Unfinished Thoughts', name: 'Unfinished Thoughts', updated: '2026-12-15T16:00:00.000Z', tags: ['one', 'two'], position: Date.parse('2026-12-15T16:00:00Z') }]);
		const loaded = (await store.read(saved.id.toLowerCase()))!;
		expect(loaded.draft.id).toBe(saved.id);
		expect(loaded.sha).toBe(saved.sha);
		expect(loaded.draft.fields).toEqual({ name: 'Unfinished Thoughts', content: 'Half a thought', category: 'one, two', format: 'markdown', 'syndicate-to': ['https://caseyagollan.com/syndication/mastodon'] });
	});

	test('saving merges what another device typed since the page opened', async () => {
		const { hub, store } = setup();
		const saved = await store.save('note', { content: 'The middle.', format: 'markdown' });
		const opened = (await store.read(saved.id))!;
		// A phone adds a line at the start while the page is open.
		await hub.edit(saved.id, doc => { Automerge.splice(doc, ['body'], 0, 0, 'From the phone. '); });
		const current = (await store.read(saved.id))!;
		expect(current.sha).not.toBe(opened.sha);
		// The page saves what it had, with a line at the end, against the version it opened.
		const again = await store.save('note', { content: 'The middle. The end.', format: 'markdown', category: 'later' }, current, opened.sha);
		expect(again.id).toBe(saved.id);
		const merged = (await store.read(saved.id))!;
		expect(merged.draft.fields.content).toBe('From the phone. The middle. The end.');
		expect(merged.draft.fields.category).toBe('later');
		expect(merged.sha).toBe(again.sha);
		// Nothing changed: nothing is sent.
		const before = hub.requests.length;
		expect((await store.save('note', merged.draft.fields, merged, merged.sha)).sha).toBe(merged.sha);
		expect(hub.requests.slice(before)).toEqual([]);
	});

	test('opens drafts the apps made, scalar strings and all, and keeps what the form has no field for', async () => {
		const { hub, store } = setup();
		const id = 'ABCDEF12-3456-4789-8ABC-DEF012345678';
		await hub.edit(id, doc => {
			doc.id = new Automerge.ImmutableString(id); doc.type = new Automerge.ImmutableString('bookmark'); doc.created = 1765800000000; doc.modified = 1765800000000;
			doc.title = 'A good page'; doc.body = 'Worth reading';
			doc.meta = { target: new Automerge.ImmutableString('https://example.com/a'), tags: [new Automerge.ImmutableString('reading')], visibility: new Automerge.ImmutableString('unlisted'), attachments: [{ file: new Automerge.ImmutableString('media/x.png'), type: new Automerge.ImmutableString('image/png') }] } as never;
		});
		const found = (await store.read(id))!;
		expect(found.draft.kind).toBe('bookmark');
		expect(found.draft.fields).toEqual({ name: 'A good page', 'bookmark-of': 'https://example.com/a', category: 'reading', content: 'Worth reading', format: 'text' });
		await store.save('bookmark', { ...found.draft.fields, content: 'Worth reading twice' }, found, found.sha);
		const doc = hub.rooms.get(id)!.doc;
		expect(JSON.parse(JSON.stringify(doc.meta))).toMatchObject({ visibility: 'unlisted', attachments: [{ file: 'media/x.png', type: 'image/png' }], target: 'https://example.com/a' });
		expect(String(doc.body)).toBe('Worth reading twice');
		// Pending edits to a published post stay the app's.
		await hub.edit('99999999-1111-4222-8333-444455556666', doc => { doc.id = new Automerge.ImmutableString('99999999-1111-4222-8333-444455556666'); doc.type = new Automerge.ImmutableString('note'); doc.body = 'x'; doc.meta = { edits: new Automerge.ImmutableString('https://caseyagollan.com/2018/02/23/1/') } as never; doc.modified = 1; });
		expect((await store.list()).map(item => item.id)).toEqual([id]);
	});

	test('files from before move to the hub keeping their 8 characters, and only the site’s own file is removed', async () => {
		const { hub, repo, store } = setup();
		repo.files.set('drafts/2026-12-01-photo-7daf9577.md', { sha: 's1', content: '---\ntype: photo\ncreated: 2026-12-01T19:05:21.359Z\nupdated: 2026-12-01T19:05:33.338Z\n---\n\nA table\n' });
		repo.files.set('drafts/the-only-secure-computer-2ff69ef4.md', { sha: 's2', content: '---\ntype: article\ntitle: "The only secure computer"\n---\n\nSomebody said…\n' });
		repo.files.set('drafts/unfinished-thoughts-00000009.md', { sha: 's3', content: '---\ntype: article\ntitle: "Snapshot"\n---\n' });
		await hub.edit('00000009-1111-4222-8333-444455556666', doc => { doc.id = new Automerge.ImmutableString('00000009-1111-4222-8333-444455556666'); doc.type = new Automerge.ImmutableString('article'); doc.title = 'On the hub'; doc.body = ''; doc.meta = {}; doc.modified = Date.parse('2026-12-14T00:00:00Z'); });
		// The hub's own snapshot isn't listed twice.
		expect((await store.list()).map(item => item.id)).toEqual(['00000009-1111-4222-8333-444455556666', '2026-12-01-photo-7daf9577', 'the-only-secure-computer-2ff69ef4']);
		const mine = (await store.read('2026-12-01-photo-7daf9577'))!;
		const moved = await store.save('photo', mine.draft.fields, mine, mine.sha);
		expect(moved.id).toBe('7DAF9577-1111-4222-8333-444455556666');
		expect(hub.rooms.get(moved.id)!.doc.created).toBe(Date.parse('2026-12-01T19:05:21.359Z'));
		expect(repo.files.has('drafts/2026-12-01-photo-7daf9577.md')).toBe(false);
		const theirs = (await store.read('the-only-secure-computer-2ff69ef4'))!;
		const taken = await store.save('article', theirs.draft.fields, theirs, theirs.sha);
		expect(taken.id.startsWith('2FF69EF4-')).toBe(true);
		// The app's file stays for the hub's snapshot to replace: same name.
		expect(repo.files.has('drafts/the-only-secure-computer-2ff69ef4.md')).toBe(true);
		expect(path(hub.rooms.get(taken.id)!.doc, taken.id, 'drafts')).toBe('drafts/the-only-secure-computer-2ff69ef4.md');
		// The old address opens the hub's draft.
		expect((await store.read('the-only-secure-computer-2ff69ef4'))!.draft.id).toBe(taken.id);
		expect((await store.list()).map(item => item.id).sort()).toEqual(['00000009-1111-4222-8333-444455556666', '2FF69EF4-1111-4222-8333-444455556666', '7DAF9577-1111-4222-8333-444455556666']);
	});

	test('deleting marks the draft deleted for every device; a save on top of it brings it back', async () => {
		const { hub, store } = setup();
		const saved = await store.save('note', { content: 'Gone soon', format: 'markdown' });
		const found = (await store.read(saved.id))!;
		await store.remove(found);
		expect(hub.rooms.get(saved.id)!.doc.deleted).toBe(true);
		expect(await store.read(saved.id)).toBeNull();
		expect(await store.list()).toEqual([]);
		// The page asks first and finds it gone; a save on top of the deleted document revives it.
		const deleted = { ...found, document: hub.rooms.get(saved.id)!.save() };
		const back = await store.save('note', { content: 'Back again', format: 'markdown' }, deleted, found.sha);
		expect(back.id).toBe(saved.id);
		expect(hub.rooms.get(saved.id)!.doc.deleted).toBe(false);
		expect(String(hub.rooms.get(saved.id)!.doc.body)).toBe('Back again');
	});

	// Guards the drafts list on /new and /posts/edit going empty whenever the hub can't be reached
	// (as when a deploy of the hub drops global_fetch_strictly_public and its sign-in check fails).
	test('with the hub out of reach every draft is still listed and opened, from the drafts folder', async () => {
		const repo = fakeRepo();
		repo.files.set('drafts/on-the-hub-00000009.md', { sha: 's1', content: '---\ntype: article\ntitle: "On the hub"\n---\n\nKept in the snapshot\n' });
		repo.files.set('drafts/2026-12-01-photo-7daf9577.md', { sha: 's2', content: '---\ntype: photo\ncreated: 2026-12-01T19:05:21.359Z\nupdated: 2026-12-01T19:05:33.338Z\n---\n\nA table\n' });
		const github = createDraftStore({ owner: 'caseyg', repo: 'caseyagollan-drafts', branch: 'main', token: 'd' }, { fetcher: repo.fetcher });
		for (const status of [401, 503, 'unreachable'] as const) {
			const down = hubClient({ url: 'https://drafts.example/', fetch: async () => { if (status === 'unreachable') throw new TypeError('fetch failed'); return new Response(null, { status }); }, token: async () => 'site-token' });
			const store = createHubDraftStore(down, github);
			const listed = await store.list();
			expect(listed.map(item => item.id).sort()).toEqual(['2026-12-01-photo-7daf9577', 'on-the-hub-00000009']);
			expect(listed.unavailable).toBeTruthy();
			const opened = (await store.read('on-the-hub-00000009'))!;
			expect(opened.draft.title).toBe('On the hub');
			expect(opened.draft.fields.content).toBe('Kept in the snapshot');
		}
	});

	test('a list from a reachable hub says nothing is wrong', async () => {
		const { store } = setup();
		await store.save('note', { content: 'Here', format: 'markdown' });
		const listed = await store.list();
		expect(listed).toHaveLength(1);
		expect(listed.unavailable).toBeUndefined();
	});

	test('a token the hub refuses is reported, never retried with anything else', async () => {
		const hub = fakeHub('other');
		const client = hubClient({ url: 'https://drafts.example', fetch: hub.fetch, token: async () => 'site-token' });
		await expect(client.list()).rejects.toThrow('did not accept');
	});

	test('file keys', () => {
		expect(fileKey('2026-12-01-photo-7daf9577.md')).toBe('7daf9577');
		expect(fileKey('20261129-7daf9577.json')).toBe('7daf9577');
		expect(fileKey('the-only-secure-computer-2FF69EF4.md')).toBe('2ff69ef4');
		expect(fileKey('notes.md')).toBeUndefined();
	});
});
