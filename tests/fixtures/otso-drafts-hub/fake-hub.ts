import * as Automerge from '@automerge/automerge';
import type { DraftDoc } from '../../../src/lib/server/publishing/drafts-hub';
import { DraftRoom, markdown, summary, type RoomStorage } from './room';

/** The hub's HTTP API over its own `DraftRoom`, one per draft, as its Durable Objects run it. */
export function fakeHub(token = 'site-token') {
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
