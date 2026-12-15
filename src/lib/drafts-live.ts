/**
 * Live editing of a draft kept on the Otso drafts hub: the composer holds the draft's Automerge
 * document and syncs it over a WebSocket, so words typed on another device (the phone, the
 * reMarkable, another tab) appear while writing, and words typed here reach them as they are typed.
 *
 * The socket is the site's own (`/new/live/<id>`, see `src/lib/server/publishing/drafts-live.ts`),
 * which passes it to the hub signed in as the site, so the browser never holds a hub token. Frames
 * are the hub's wire protocol: binary Automerge sync messages both ways, and JSON text notices from
 * the hub, which are ignored here.
 *
 * Only the title and the body are live; the other fields go with Save draft, which writes them as a
 * change at the version shown here (`version`), so it doesn't undo anything synced meanwhile.
 */
import type * as AutomergeModule from '@automerge/automerge/slim';

type Automerge = typeof AutomergeModule;
type Heads = string[];
interface LiveDoc { title?: unknown; body?: unknown; modified?: number }

export const LIVE_DRAFT_PATH = '/new/live/';
/** The hub names drafts by uppercase UUID; any other draft is still a file in the drafts repository. */
export const HUB_DRAFT_ID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
export const isHubDraft = (id: string | undefined): id is string => !!id && HUB_DRAFT_ID.test(id);
export const liveDraftPath = (id: string) => `${LIVE_DRAFT_PATH}${id}`;

/** A draft's version as the form carries it (`draft-sha`): its document's heads. The server writes it the same way. */
export const liveVersion = (heads: readonly string[]) => [...heads].sort().join('.');
export const liveHeads = (version: string | undefined): Heads => version?.split('.').filter(head => /^[0-9a-f]{64}$/.test(head)) ?? [];

/** The words as the draft keeps them, the way the server writes a draft's title and body (`draftToFront`). */
export const keptTitle = (text: string) => text.replace(/\r\n?/g, '\n').trim();
export const keptBody = (text: string) => text.replace(/\r\n?/g, '\n').replace(/^\n+|\s+$/g, '');

/** What the page shows: the title is left out where the post type has no title field. */
export interface LiveText { title?: string; body: string }
/** Where a place in the text shown before a remote change is afterwards. */
export type Moves = { title: (offset: number) => number; body: (offset: number) => number };

export interface SocketLike {
	binaryType: string;
	readonly readyState: number;
	send(data: Uint8Array | string): void;
	close(): void;
	onopen: ((event: never) => void) | null;
	onmessage: ((event: MessageEvent) => void) | null;
	onclose: ((event: never) => void) | null;
	onerror: ((event: never) => void) | null;
}

export interface LiveOptions {
	automerge: Automerge;
	/** The version the page opened (its `draft-sha`). */
	version: string;
	connect: () => SocketLike;
	/** The words in the page now, as typed. */
	read: () => LiveText;
	/** Shows words that came from elsewhere, with where each place in the old words went. */
	apply: (text: LiveText, moves: Moves) => void;
	/** The version shown changed: the form's `draft-sha` follows it. */
	onversion?: (version: string) => void;
	now?: () => number;
	/** How long typing waits before it is sent. */
	delay?: number;
}

const OPEN = 1;
const KEYS = ['title', 'body'] as const;
const str = (value: unknown) => value === undefined || value === null ? '' : String(value);
const sameHeads = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().every((head, index) => head === [...b].sort()[index]);

/** A text's place mapped across an edit by what the two texts share at either end. */
export function diffMove(before: string, after: string): (offset: number) => number {
	let start = 0;
	while (start < before.length && start < after.length && before[start] === after[start]) start++;
	let end = 0;
	while (end < before.length - start && end < after.length - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++;
	// A place inside the words that changed goes to the end of what replaced them.
	return offset => offset <= start ? offset : offset >= before.length - end ? offset + after.length - before.length : after.length - end;
}

export class LiveDraft {
	private readonly am: Automerge;
	private doc: AutomergeModule.Doc<LiveDoc>;
	private sync: AutomergeModule.SyncState;
	/** The heads whose words the page shows (with whatever was typed since). */
	private shown: Heads;
	private socket: SocketLike | undefined;
	private timer: ReturnType<typeof setTimeout> | undefined;
	private retry: ReturnType<typeof setTimeout> | undefined;
	private tries = 0;
	private stopped = false;
	private waiting: (() => void)[] = [];

	constructor(private readonly options: LiveOptions) {
		this.am = options.automerge;
		this.doc = this.am.init<LiveDoc>();
		this.sync = this.am.initSyncState();
		this.shown = liveHeads(options.version);
	}

	/** The version the page shows, for the form. */
	get version() { return liveVersion(this.shown); }
	/** Whether the hub has everything written here. */
	get settled() { return this.loaded && !!this.socket && this.socket.readyState === OPEN && this.am.hasOurChanges(this.doc, this.sync) && !this.timer; }
	private get loaded() { return this.shown.length > 0 && this.am.hasHeads(this.doc, this.shown); }

	start() {
		this.stopped = false;
		this.open();
		return this;
	}

	stop() {
		this.stopped = true;
		clearTimeout(this.timer); this.timer = undefined;
		clearTimeout(this.retry);
		const socket = this.socket;
		this.socket = undefined;
		if (socket) { socket.onclose = null; socket.onmessage = null; socket.close(); }
		for (const done of this.waiting.splice(0)) done();
	}

	/** Something was typed: it is sent once typing pauses. */
	touch() {
		if (this.stopped) return;
		clearTimeout(this.timer);
		this.timer = setTimeout(() => { this.timer = undefined; this.commit(); }, this.options.delay ?? 150);
	}

	/**
	 * Sends what was typed now and waits until the hub has it, for at most `ms`. Save draft and
	 * Publish wait for this, so the version they send is one the hub holds.
	 */
	async settle(ms = 3000): Promise<boolean> {
		clearTimeout(this.timer); this.timer = undefined;
		this.commit();
		if (!this.settled && !this.stopped) {
			await new Promise<void>(resolve => {
				const done = () => { clearTimeout(limit); resolve(); };
				const limit = setTimeout(() => { this.waiting = this.waiting.filter(one => one !== done); resolve(); }, ms);
				this.waiting.push(done);
			});
		}
		this.options.onversion?.(this.version);
		return this.settled;
	}

	private open() {
		if (this.stopped) return;
		let socket: SocketLike;
		try { socket = this.options.connect(); } catch { this.again(); return; }
		this.socket = socket;
		socket.binaryType = 'arraybuffer';
		socket.onopen = () => {
			this.tries = 0;
			// A new connection starts its sync afresh; Automerge works out what each side lacks.
			this.sync = this.am.initSyncState();
			this.flush();
		};
		socket.onmessage = event => {
			if (typeof event.data === 'string') return;
			const bytes = event.data instanceof Uint8Array ? event.data : new Uint8Array(event.data as ArrayBuffer);
			this.receive(bytes);
		};
		socket.onclose = () => {
			if (this.socket === socket) this.socket = undefined;
			this.again();
		};
		socket.onerror = () => { /* onclose follows. */ };
	}

	private again() {
		if (this.stopped) return;
		clearTimeout(this.retry);
		const wait = Math.min(30_000, 1000 * 2 ** this.tries++);
		this.retry = setTimeout(() => this.open(), wait);
	}

	private receive(message: Uint8Array) {
		// Words typed here go in first, at the version they were typed on, so nothing typed is lost.
		this.commit(false);
		try {
			[this.doc, this.sync] = this.am.receiveSyncMessage(this.doc, this.sync, message);
		} catch {
			this.socket?.close();
			return;
		}
		this.commit(false);
		this.show();
		this.flush();
	}

	/** Writes what the page shows as a change at the shown version. Returns whether there was one. */
	private commit(send = true): boolean {
		if (!this.loaded) return false;
		const typed = this.options.read();
		const local = { title: typed.title === undefined ? undefined : keptTitle(typed.title), body: keptBody(typed.body) };
		const base = this.am.view(this.doc, this.shown);
		const differs = KEYS.filter(key => local[key] !== undefined && local[key] !== str(base[key]));
		if (!differs.length) return false;
		const now = this.options.now?.() ?? Date.now();
		const { newDoc, newHeads } = this.am.changeAt(this.doc, this.shown, { message: 'Edit on caseyagollan.com', time: Math.floor(now / 1000) }, draft => {
			for (const key of differs) {
				if (typeof base[key] === 'string') this.am.updateText(draft, [key], local[key]!);
				else draft[key] = local[key];
			}
			draft.modified = now;
		});
		this.doc = newDoc;
		if (newHeads) this.shown = newHeads;
		if (send) { this.show(); this.flush(); }
		return true;
	}

	/** Shows the document's words where they differ from the page's, keeping each place in the words where it was. */
	private show() {
		const heads = this.am.getHeads(this.doc);
		if (!this.loaded || sameHeads(heads, this.shown)) { this.report(); return; }
		const before = this.am.view(this.doc, this.shown);
		const typed = this.options.read();
		const now = this.current();
		const next: LiveText = { body: str(now.body) };
		if (typed.title !== undefined) next.title = str(now.title);
		const changed = KEYS.some(key => next[key] !== undefined && next[key] !== str(before[key]));
		if (changed) {
			const moves = {} as Moves;
			for (const key of KEYS) {
				const raw = typed[key] ?? '';
				const kept = key === 'title' ? keptTitle(raw) : keptBody(raw);
				const lead = key === 'body' ? raw.replace(/\r\n?/g, '\n').length - raw.replace(/\r\n?/g, '\n').replace(/^\n+/, '').length : raw.length - raw.trimStart().length;
				const tail = raw.slice(lead + kept.length);
				const after = next[key] ?? '';
				if (after === kept) { moves[key] = offset => offset; if (next[key] !== undefined) next[key] = raw; continue; }
				const move = this.mover(before, now, key, str(before[key]), after);
				moves[key] = offset => {
					const at = offset - lead;
					if (at < 0) return 0;
					if (at > kept.length) return after.length + Math.min(at - kept.length, tail.length);
					return move(at);
				};
				// Words unchanged stay exactly as typed; spaces after the last word are still being typed and stay too.
				if (next[key] !== undefined) next[key] = after + tail;
			}
			this.shown = heads;
			this.options.apply(next, moves);
		} else this.shown = heads;
		this.report();
	}

	/**
	 * The document as it stands, read afresh. After `changeAt` merges with changes made meanwhile,
	 * Automerge 3.5's JavaScript copy of the document can hold the texts spliced wrongly while the
	 * document itself is right, so its words are never read from `this.doc` directly.
	 */
	private current() { return this.am.view(this.doc, this.am.getHeads(this.doc)); }

	private mover(before: AutomergeModule.Doc<LiveDoc>, now: AutomergeModule.Doc<LiveDoc>, key: 'title' | 'body', old: string, after: string): (offset: number) => number {
		if (typeof before[key] !== 'string' || typeof now[key] !== 'string') return diffMove(old, after);
		return offset => {
			try {
				const cursor = this.am.getCursor(before, [key], offset >= old.length ? 'end' : offset);
				return this.am.getCursorPosition(this.doc, [key], cursor);
			} catch { return diffMove(old, after)(offset); }
		};
	}

	private report() {
		this.options.onversion?.(this.version);
		if (this.settled) for (const done of this.waiting.splice(0)) done();
	}

	private flush() {
		const socket = this.socket;
		if (!socket || socket.readyState !== OPEN) return;
		for (;;) {
			const [sync, message] = this.am.generateSyncMessage(this.doc, this.sync);
			this.sync = sync;
			if (!message) break;
			socket.send(message);
		}
		if (this.settled) for (const done of this.waiting.splice(0)) done();
	}
}
