import { describe, expect, test } from 'bun:test';
import { assembler, CALL_MESSAGE_MAX, CALL_NAME_MAX, callName, callTable, initials, offers, parseCallData, parseCallMessage, pieces, STUN_SERVERS } from '../src/lib/call';
import { inTurn } from '../src/lib/call-voices.svelte';
import { callRole, iceServers } from '../src/lib/server/call';
import { inviteLink, keepPass, PASS_COOKIE, passFor, passMayEdit } from '../src/lib/server/table-pass';
import { tableSyncRequest } from '../src/lib/server/tables/sync-route';
import { voiceBrief, voiceMessages, voiceTurn } from '../src/lib/voice-thread';

const ORIGIN = 'https://caseyagollan.com';

function bucket() {
	const files: Record<string, string> = {};
	return {
		get: async (key: string) => (key in files ? { json: async () => JSON.parse(files[key]) } : null),
		put: async (key: string, value: string) => void (files[key] = value),
		delete: async (key: string) => void delete files[key]
	} as never as R2Bucket;
}

/** A browser that opened an invitation to `table` and kept it. */
async function invited(store: R2Bucket, table = 'calm1234') {
	const token = new URL(await inviteLink(store, ORIGIN, table)).searchParams.get('pass');
	const kept = await keepPass(store, new Request(`${ORIGIN}/tables/${table}`), table, token);
	return { cookie: `${PASS_COOKIE}=${kept}` };
}

describe('call messages', () => {
	test('names are one clean line, cut to length', () => {
		expect(callName('  Robin\n\tSloan  ')).toBe('Robin Sloan');
		expect(callName('a‮b')).toBe('a b');
		expect(callName('')).toBe('Guest');
		expect(callName(7, 'Host')).toBe('Host');
		expect([...callName('x'.repeat(200))].length).toBe(CALL_NAME_MAX);
		expect(initials('Robin Sloan')).toBe('RS');
		expect(initials('ada')).toBe('A');
	});

	test('a room reads only well-formed messages', () => {
		expect(parseCallMessage(JSON.stringify({ type: 'call:join', name: ' Robin ', audio: true, video: 'yes' }))).toEqual({ type: 'call:join', name: 'Robin', audio: true, video: false });
		expect(parseCallMessage(JSON.stringify({ type: 'call:state', audio: true, video: false, cursor: 'abc' }))).toEqual({ type: 'call:state', audio: true, video: false, cursor: 'abc' });
		expect(parseCallMessage(JSON.stringify({ type: 'call:join', name: 'Robin', audio: true, video: false, cursor: 7 }))).toEqual({ type: 'call:join', name: 'Robin', audio: true, video: false });
		expect(parseCallMessage(JSON.stringify({ type: 'call:signal', to: 'abc', signal: { description: { type: 'offer', sdp: 'v=0' }, extra: 1 } }))).toEqual({ type: 'call:signal', to: 'abc', signal: { description: { type: 'offer', sdp: 'v=0' } } });
		expect(parseCallMessage(JSON.stringify({ type: 'call:signal', to: 'abc', signal: { candidate: null } }))).toEqual({ type: 'call:signal', to: 'abc', signal: { candidate: null } });
		expect(parseCallMessage(JSON.stringify({ type: 'call:signal', to: 'abc', signal: { description: { type: 'rollback', sdp: '' } } }))).toBeNull();
		expect(parseCallMessage(JSON.stringify({ type: 'move', x: 1, y: 2 }))).toBeNull();
		expect(parseCallMessage('x'.repeat(CALL_MESSAGE_MAX + 1))).toBeNull();
		expect(parseCallMessage('{')).toBeNull();
	});

	test('calls happen on a table’s page, and one side of each pair offers', () => {
		expect(callTable('/tables/calm1234')).toBe('calm1234');
		expect(callTable('/tables')).toBeNull();
		expect(callTable('/posts/calm1234')).toBeNull();
		expect(offers('a', 'b')).toBe(true);
		expect(offers('b', 'a')).toBe(false);
	});

	test('a long message crosses in pieces and comes back whole', () => {
		const text = JSON.stringify({ type: 'listening', on: true, pad: 'é'.repeat(50) });
		const sent = pieces(text, 3, 16);
		expect(sent.length).toBeGreaterThan(3);
		const take = assembler();
		const got = sent.map(take);
		expect(got.slice(0, -1).every((one) => one === null)).toBe(true);
		expect(got.at(-1)).toBe(text);
		// A piece out of step is dropped, and the next whole message still arrives.
		expect(take(sent[2])).toBeNull();
		expect(pieces('ok', 4).map(take)).toEqual(['ok']);
		expect(parseCallData(JSON.stringify({ type: 'listening', on: 1 }))).toEqual({ type: 'listening', on: false });
		expect(parseCallData(JSON.stringify({ type: 'table', document: {} }))).toBeNull();
	});
});

describe('who may be on a call', () => {
	test('the owner, or a guest holding an invitation to that table', async () => {
		const store = bucket();
		const env = { PUBLISHING_STATE: store };
		const guest = await invited(store);
		const visit = (headers: Record<string, string> = {}) => new Request(`${ORIGIN}/parties/cursors/x`, { headers });
		expect(await callRole(visit(), env, 'calm1234', async () => true)).toBe('owner');
		expect(await callRole(visit(guest), env, 'calm1234', async () => false)).toBe('guest');
		expect(await callRole(visit(guest), env, 'other123', async () => false)).toBeNull();
		expect(await callRole(visit(), env, 'calm1234', async () => false)).toBeNull();
		expect(await callRole(visit(guest), env, null, async () => true)).toBeNull();
	});

	test('an invitation lets its holder join, and changes nothing through the site', async () => {
		const store = bucket();
		const guest = await invited(store);
		const request = new Request(`${ORIGIN}/api/tables/calm1234`, { headers: guest });
		expect(await passFor(request, store, 'calm1234')).toMatchObject({ edit: false, call: true });
		expect(await passMayEdit(new Request(`${ORIGIN}/api/tables/calm1234`, { method: 'PUT', headers: guest }), store, 'calm1234')).toBe(false);
	});

	test('the table’s sync room is told who is asking, whatever the browser says', async () => {
		const store = bucket();
		const guest = await invited(store);
		const seen: { role: string | null; method: string }[] = [];
		const env = {
			PUBLISHING_STATE: store,
			TABLE_SYNC: { idFromName: (name: string) => name, get: () => ({ fetch: async (request: Request) => (seen.push({ role: request.headers.get('x-table-role'), method: request.method }), new Response('ok')) }) } as never
		};
		const ask = (headers: Record<string, string>, init: RequestInit = {}) => tableSyncRequest(new Request(`${ORIGIN}/parties/table-sync/calm1234`, { ...init, headers: { origin: ORIGIN, ...headers } }), env, async () => false);
		expect((await ask({ 'x-table-role': 'owner' })).status).toBe(403);
		expect((await ask({ ...guest, 'x-table-role': 'owner' })).status).toBe(200);
		expect((await ask({ ...guest, origin: 'https://elsewhere.example' })).status).toBe(403);
		expect((await tableSyncRequest(new Request(`${ORIGIN}/parties/table-sync/calm1234`, { headers: { origin: ORIGIN } }), env, async () => true)).status).toBe(200);
		expect((await tableSyncRequest(new Request(`${ORIGIN}/parties/table-sync/calm1234`, { headers: { origin: ORIGIN } }), { PUBLISHING_STATE: store }, async () => true)).status).toBe(404);
		expect(seen).toEqual([{ role: 'guest', method: 'GET' }, { role: 'owner', method: 'GET' }]);
	});
});

describe('network servers', () => {
	test('STUN alone until relays are set up', async () => {
		expect(await iceServers({})).toEqual(STUN_SERVERS);
	});

	test('with a TURN key, Cloudflare’s short-lived servers, without the port browsers block', async () => {
		let asked: { url: string; auth: string | null } | undefined;
		const ask = (async (url: string, init: RequestInit) => {
			asked = { url, auth: new Headers(init.headers).get('authorization') };
			return Response.json({ iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'turn:turn.cloudflare.com:3478?transport=udp', 'turn:turn.cloudflare.com:53?transport=udp'], username: 'u', credential: 'c' }] });
		}) as never as typeof fetch;
		const servers = await iceServers({ TURN_KEY_ID: 'key', TURN_KEY_API_TOKEN: 'secret' }, ask);
		expect(asked).toEqual({ url: 'https://rtc.live.cloudflare.com/v1/turn/keys/key/credentials/generate-ice-servers', auth: 'Bearer secret' });
		expect(JSON.stringify(servers)).not.toContain(':53');
		expect(servers[0]).toMatchObject({ username: 'u', credential: 'c' });
		expect(await iceServers({ TURN_KEY_ID: 'key', TURN_KEY_API_TOKEN: 'secret' }, (async () => new Response('no', { status: 500 })) as never)).toEqual(STUN_SERVERS);
	});
});

describe('voice notes on a call', () => {
	test('what a guest said is kept under their name', () => {
		const turn = voiceTurn({ kind: 'passage', note: 'abc', n: 2, heard: 'book the big room', was: 'note', text: 'Book the big room.', speaker: 'Robin' }, 1000);
		expect(turn).toMatchObject({ by: 'Robin', heard: 'book the big room' });
		expect(voiceTurn({ kind: 'passage', note: 'abc', n: 1, heard: 'hello', was: 'note' }, 1000)?.by).toBeUndefined();
		const messages = voiceMessages(turn!, { name: 'Casey' } as never);
		expect(JSON.stringify(messages)).toContain('Robin: book the big room');
		expect(voiceBrief([turn!])).toContain('Robin (a guest on a call with Casey) said');
	});

	test('one passage is set down at a time, in the order asked', async () => {
		const turn = inTurn();
		const order: string[] = [];
		const slow = turn(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); order.push('first'); });
		const failing = turn(async () => { order.push('second'); throw new Error('no'); });
		const last = turn(async () => { order.push('third'); return 3; });
		await slow;
		await failing.catch(() => {});
		expect(await last).toBe(3);
		expect(order).toEqual(['first', 'second', 'third']);
	});
});
