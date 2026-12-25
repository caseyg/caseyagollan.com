/**
 * Word from the Otso drafts hub whenever any draft changes on any device: a moved draft (Casey's
 * own order), a new one, a renamed or retagged one, one deleted. The drafts page listens so its
 * list stays as the phone and the reMarkable leave it, without reloading.
 *
 * The socket is the site's own (`/new/live/drafts`, `src/lib/server/publishing/drafts-live.ts`),
 * which the Worker passes to the hub's `/v1/drafts/events` signed in as the site. The hub sends
 * `{"type":"changed","draft":{"id",...}}`; its summary leaves out the order and the tags, so the
 * page reads the changed draft's line again (`/api/drafts/order?id=`).
 */

export const DRAFT_EVENTS_PATH = '/new/live/drafts';

export interface DraftEventSocket {
	send(data: string): void;
	close(): void;
	addEventListener(type: 'message', listener: (event: { data: unknown }) => void): void;
	addEventListener(type: 'open' | 'close' | 'error', listener: () => void): void;
}

interface Options {
	/** Called with a draft's id (upper case) each time the hub says it changed. */
	onchange: (id: string) => void;
	/** Called after the socket reconnects, when changes may have been missed. */
	onreconnect?: () => void;
	connect?: (url: string) => DraftEventSocket;
	/** How long between pings that keep the socket open, in ms. */
	ping?: number;
}

/** The id of the draft a hub message says changed, if it says one did. */
export function changedDraft(data: unknown): string | undefined {
	if (typeof data !== 'string') return undefined;
	try {
		const message = JSON.parse(data) as { type?: unknown; draft?: { id?: unknown } };
		return message.type === 'changed' && typeof message.draft?.id === 'string' ? message.draft.id.toUpperCase() : undefined;
	} catch { return undefined; }
}

/** Listens for changed drafts until the returned function is called, reconnecting with a growing pause. */
export function watchDrafts({ onchange, onreconnect, connect, ping = 30_000 }: Options): () => void {
	const open = connect ?? ((url: string) => new WebSocket(url) as unknown as DraftEventSocket);
	let socket: DraftEventSocket | undefined, timer: ReturnType<typeof setTimeout> | undefined, pinger: ReturnType<typeof setInterval> | undefined;
	let stopped = false, failures = 0, opened = false;
	const start = () => {
		if (stopped) return;
		const url = new URL(DRAFT_EVENTS_PATH, location.href);
		url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
		const current = socket = open(url.href);
		current.addEventListener('open', () => {
			if (opened) onreconnect?.();
			opened = true;
			failures = 0;
			pinger = setInterval(() => { try { current.send('ping'); } catch { /* closing */ } }, ping);
		});
		current.addEventListener('message', (event) => { const id = changedDraft(event.data); if (id) onchange(id); });
		current.addEventListener('close', () => {
			clearInterval(pinger);
			if (stopped || socket !== current) return;
			failures++;
			timer = setTimeout(start, Math.min(60_000, 1_000 * 2 ** Math.min(failures, 6)));
		});
	};
	start();
	return () => { stopped = true; clearTimeout(timer); clearInterval(pinger); socket?.close(); };
}
