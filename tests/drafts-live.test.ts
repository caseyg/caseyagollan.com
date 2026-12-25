import { describe, expect, test } from 'bun:test';
import * as Automerge from '@automerge/automerge';
import { LiveDraft, diffMove, isHubDraft, liveVersion, type LiveText, type Moves, type SocketLike } from '../src/lib/drafts-live';
import { draftLiveSocket } from '../src/lib/server/publishing/drafts-live';
import { DraftRoom, type DraftDoc, type RoomStorage } from './fixtures/otso-drafts-hub/room';

const ID = '0A1B2C3D-0000-4000-8000-000000000001';
const wait = (ms = 0) => new Promise(resolve => setTimeout(resolve, ms));

function memory(): RoomStorage {
	const data = new Map<string, Uint8Array>();
	return { get: async key => data.get(key), put: async (key, value) => { data.set(key, value); }, delete: async keys => { for (const key of keys) data.delete(key); }, list: async prefix => [...data.keys()].filter(key => key.startsWith(prefix)) };
}

/** A hub room with a draft in it, made as the apps make one. */
async function hubRoom(body: string, title = '') {
	const room = new DraftRoom(ID, memory());
	await room.load();
	const doc = Automerge.change(Automerge.init<DraftDoc>(), draft => {
		draft.id = new Automerge.ImmutableString(ID);
		draft.type = new Automerge.ImmutableString('note');
		draft.title = title; draft.body = body; draft.meta = {}; draft.created = 1; draft.modified = 1; draft.deleted = false;
	});
	await room.merge(Automerge.save(doc));
	return room;
}

/** Another device's edit to the room. */
async function phone(room: DraftRoom, change: (doc: DraftDoc) => void) {
	await room.merge(Automerge.save(Automerge.change(Automerge.clone(room.doc), { message: 'Edit on a phone' }, change)));
}

/** A socket to the room, as the hub's Durable Object serves one: binary sync messages both ways, delivered later. */
let peers = 0;
function socketTo(room: DraftRoom, log: { sockets: FakeSocket[] }) {
	return (): SocketLike => {
		const socket = new FakeSocket(room, `peer-${++peers}`);
		log.sockets.push(socket);
		return socket;
	};
}
class FakeSocket implements SocketLike {
	binaryType = '';
	readyState = 0;
	onopen: SocketLike['onopen'] = null;
	onmessage: SocketLike['onmessage'] = null;
	onclose: SocketLike['onclose'] = null;
	onerror: SocketLike['onerror'] = null;
	constructor(private readonly room: DraftRoom, private readonly peer: string) {
		setTimeout(() => {
			this.readyState = 1;
			this.onopen?.(undefined as never);
			this.room.connect(peer, message => setTimeout(() => { if (this.readyState === 1) this.onmessage?.({ data: message.slice().buffer } as MessageEvent); }));
		});
	}
	send(data: Uint8Array | string) { if (typeof data !== 'string') setTimeout(() => void this.room.receive(this.peer, data.slice())); }
	close() { this.readyState = 3; this.room.disconnect(this.peer); }
	drop() { this.close(); this.onclose?.(undefined as never); }
}

/** A page: its words, and what the live draft did to them. */
function page(text: LiveText) {
	const shown = { text: { ...text }, applied: [] as { text: LiveText; moves: Moves }[], version: '' };
	return {
		shown,
		read: () => ({ ...shown.text }),
		apply: (next: LiveText, moves: Moves) => { shown.text = { ...next }; shown.applied.push({ text: next, moves }); },
		onversion: (version: string) => { shown.version = version; }
	};
}

describe('drafts live', () => {
	test('shows a change made on another device, keeping the cursor in the words it was in', async () => {
		const room = await hubRoom('Hello world', 'Greeting');
		const view = page({ title: 'Greeting', body: 'Hello world' });
		const log = { sockets: [] as FakeSocket[] };
		const live = new LiveDraft({ automerge: Automerge, version: liveVersion(Automerge.getHeads(room.doc)), connect: socketTo(room, log), ...view }).start();
		await wait(20);
		await phone(room, draft => { Automerge.splice(draft, ['body'], 6, 0, 'big '); });
		await wait(20);
		expect(view.shown.text).toEqual({ title: 'Greeting', body: 'Hello big world' });
		// A cursor before the words added stays; one after them moves on with its words.
		const { moves } = view.shown.applied.at(-1)!;
		expect(moves.body(5)).toBe(5);
		expect(moves.body(8)).toBe(12);
		expect(moves.body(11)).toBe(15);
		expect(view.shown.version).toBe(liveVersion(Automerge.getHeads(room.doc)));
		live.stop();
	});

	test('sends what is typed, and settles once the hub has it', async () => {
		const room = await hubRoom('First line');
		const view = page({ body: 'First line' });
		const live = new LiveDraft({ automerge: Automerge, version: liveVersion(Automerge.getHeads(room.doc)), connect: socketTo(room, { sockets: [] }), delay: 5, ...view }).start();
		await wait(20);
		view.shown.text.body = 'First line\n\nSecond line';
		live.touch();
		expect(await live.settle(500)).toBe(true);
		await wait(10);
		expect(String(room.doc.body)).toBe('First line\n\nSecond line');
		// The page has no title field: the title isn't touched.
		expect(Automerge.getHistory(room.doc).at(-1)!.change.message).toBe('Edit on caseyagollan.com');
		expect(String(room.doc.title)).toBe('');
		expect(view.shown.version).toBe(liveVersion(Automerge.getHeads(room.doc)));
		expect(view.shown.applied).toEqual([]);
		live.stop();
	});

	test('words typed here and on a phone at the same time both stay', async () => {
		const room = await hubRoom('one two three', 'Title');
		const view = page({ title: 'Title', body: 'one two three' });
		const live = new LiveDraft({ automerge: Automerge, version: liveVersion(Automerge.getHeads(room.doc)), connect: socketTo(room, { sockets: [] }), delay: 50, ...view }).start();
		await wait(20);
		// Typed here, not sent yet, when the phone's change comes in.
		view.shown.text = { title: 'Title!', body: 'one two three four' };
		live.touch();
		await phone(room, draft => { Automerge.splice(draft, ['body'], 0, 0, 'zero '); });
		await wait(20);
		expect(view.shown.text).toEqual({ title: 'Title!', body: 'zero one two three four' });
		expect(await live.settle(500)).toBe(true);
		await wait(10);
		expect(String(room.doc.body)).toBe('zero one two three four');
		expect(String(room.doc.title)).toBe('Title!');
		live.stop();
	});

	test('keeps spaces still being typed at the end, and what was typed before the draft loaded', async () => {
		const room = await hubRoom('Draft');
		const opened = liveVersion(Automerge.getHeads(room.doc));
		await phone(room, draft => { Automerge.splice(draft, ['body'], 0, 0, 'A '); });
		const view = page({ body: 'Draft words ' });
		const live = new LiveDraft({ automerge: Automerge, version: opened, connect: socketTo(room, { sockets: [] }), delay: 5, ...view }).start();
		await wait(30);
		expect(view.shown.text.body).toBe('A Draft words ');
		await live.settle(500);
		await wait(10);
		expect(String(room.doc.body)).toBe('A Draft words');
		live.stop();
	});

	test('carries on after the socket drops', async () => {
		const room = await hubRoom('Start');
		const view = page({ body: 'Start' });
		const log = { sockets: [] as FakeSocket[] };
		const live = new LiveDraft({ automerge: Automerge, version: liveVersion(Automerge.getHeads(room.doc)), connect: socketTo(room, log), delay: 5, ...view }).start();
		await wait(20);
		log.sockets[0]!.drop();
		view.shown.text.body = 'Start, offline';
		live.touch();
		await wait(1100);
		expect(log.sockets.length).toBe(2);
		expect(await live.settle(500)).toBe(true);
		await wait(10);
		expect(String(room.doc.body)).toBe('Start, offline');
		live.stop();
	});

	test('moves a place across an edit by what the texts share', () => {
		const move = diffMove('hello world', 'hello brave world');
		expect(move(3)).toBe(3);
		expect(move(8)).toBe(14);
		expect(move(11)).toBe(17);
		expect(isHubDraft(ID)).toBe(true);
		expect(isHubDraft('2026-12-05-note-abcd1234')).toBe(false);
	});
});

describe('drafts live socket', () => {
	const request = (path: string, headers: Record<string, string> = {}) => new Request(`https://caseyagollan.com${path}`, { headers: { upgrade: 'websocket', origin: 'https://caseyagollan.com', cookie: '__Host-indieauth-session=s', ...headers } });
	function env(session: boolean) {
		const hubRequests: Request[] = [];
		const store = { invoke: async (op: string) => op === 'session' ? (session ? { csrf: 'c' } : null) : op === 'siteToken' ? { token: 'site-token' } : null };
		return {
			hubRequests,
			env: {
				AUTH_ENABLED: 'true', AUTH_ORIGIN: 'https://caseyagollan.com', AUTH_STORE: { idFromName: () => 'owner', get: () => store },
				PUBLISHING_ENABLED: 'true', PUBLISHING_GITHUB_OWNER: 'caseyg', PUBLISHING_GITHUB_REPO: 'caseyagollan-content', PUBLISHING_DRAFTS_GITHUB_REPO: 'caseyagollan-drafts', PUBLISHING_GITHUB_TOKEN: 't',
				DRAFTS_HUB_URL: 'https://drafts.example',
				DRAFTS_HUB: { fetch: async (forwarded: Request) => { hubRequests.push(forwarded); return new Response(null, { status: forwarded.headers.get('Authorization') === 'Bearer site-token' ? 200 : 401 }); } }
			} as never
		};
	}

	test('refuses anything but the owner’s own socket for a hub draft', async () => {
		const { env: signedIn } = env(true);
		expect((await draftLiveSocket(request('/new/live/not-a-draft'), signedIn)).status).toBe(404);
		expect((await draftLiveSocket(request(`/new/live/${ID}`, { upgrade: '' }), signedIn)).status).toBe(426);
		expect((await draftLiveSocket(request(`/new/live/${ID}`, { origin: 'https://elsewhere.example' }), signedIn)).status).toBe(403);
		const { env: visitor, hubRequests } = env(false);
		expect((await draftLiveSocket(request(`/new/live/${ID}`), visitor)).status).toBe(403);
		expect(hubRequests).toEqual([]);
	});

	test('opens the hub’s sync socket signed in as the site', async () => {
		const { env: signedIn, hubRequests } = env(true);
		// The stand-in hub answers 200, not 101, so the site reports it didn't open.
		expect((await draftLiveSocket(request(`/new/live/${ID}`), signedIn)).status).toBe(502);
		expect(hubRequests.map(one => [one.url, one.headers.get('Upgrade'), one.headers.get('Authorization'), one.headers.get('cookie')])).toEqual([
			[`https://drafts.example/v1/drafts/${ID}/sync`, 'websocket', 'Bearer site-token', null]
		]);
	});

	test('passes the owner’s drafts list socket to the hub’s change notices', async () => {
		const { env: signedIn, hubRequests } = env(true);
		expect((await draftLiveSocket(request('/new/live/drafts'), signedIn)).status).toBe(502);
		expect(hubRequests.map(one => [one.url, one.headers.get('Authorization')])).toEqual([['https://drafts.example/v1/drafts/events', 'Bearer site-token']]);
		const { env: visitor, hubRequests: none } = env(false);
		expect((await draftLiveSocket(request('/new/live/drafts'), visitor)).status).toBe(403);
		expect(none).toEqual([]);
	});
});
