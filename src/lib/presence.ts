/**
 * Who is on a table's page: the messages a page and its room exchange, and the rules both ends
 * apply to them. The room is a Durable Object (`CursorRoom`, `src/lib/server/presence/room.ts`),
 * one per table, reached at `/parties/cursors/<room>`. The class, its binding and that address
 * keep the name they were deployed under, from when every page showed its visitors' cursors.
 *
 * Nothing here is stored: a visitor is known for as long as their connection.
 */

/** The party name PartyServer gives the `CURSORS` binding. */
export const ROOM_PARTY = 'cursors';

/** How often a page sends what it sees of a table, at most. */
export const VIEW_INTERVAL_MS = 100;

/** Visitors on one page at once; the room turns away anyone past this. */
export const ROOM_CAPACITY = 64;

/**
 * Visitors' colors: bright enough to read on the site's gray, none of them the accent blue,
 * which means "you can click this" everywhere else.
 */
export const VISITOR_COLORS = ['#ff3b6b', '#ff8a00', '#ffd400', '#2ee66b', '#00d4d4', '#b26bff', '#ff5ce1', '#ffffff'] as const;

/**
 * What a visitor sees of a table: their canvas's camera (`x`, `y` and zoom `z`, as tldraw keeps
 * it) and the size of their view in screen pixels. Whoever follows them shows the same part of
 * the table (`tables/canvas/follow.ts`).
 */
export interface VisitorView {
	x: number;
	y: number;
	z: number;
	w: number;
	h: number;
	/** Whose view theirs is following, by connection. */
	following?: string;
}

export interface Visitor {
	color: string;
	/** The part of the table they see. */
	view?: VisitorView;
}

/** A page to its room. */
export type ClientMessage = { type: 'view'; view: VisitorView };

/** A room to its pages. `cursors` and `cursor` are the names pages already open know these by. */
export type ServerMessage =
	| { type: 'sync'; self: string; cursors: Record<string, Visitor> }
	| { type: 'update'; id: string; cursor: Visitor }
	| { type: 'remove'; id: string };

/** Reads a page's message, or `null` for anything malformed. Rooms never trust what pages send. */
export function parseClientMessage(raw: unknown): ClientMessage | null {
	if (typeof raw !== 'string' || raw.length > 512) return null;
	let data: unknown;
	try {
		data = JSON.parse(raw);
	} catch {
		return null;
	}
	if (!data || typeof data !== 'object') return null;
	const message = data as Record<string, unknown>;
	if (message.type === 'view') {
		const view = cleanView(message.view);
		return view ? { type: 'view', view } : null;
	}
	return null;
}

/** The farthest a camera can be from a table's middle, and the largest view, that a room passes on. */
const MAX_REACH = 10_000_000;
const MAX_SCREEN = 20_000;

/** A view as a room passes it on: every number finite and within reason, or `null`. */
export function cleanView(raw: unknown): VisitorView | null {
	if (!raw || typeof raw !== 'object') return null;
	const { x, y, z, w, h, following } = raw as Record<string, unknown>;
	if (![x, y, z, w, h].every((value) => typeof value === 'number' && Number.isFinite(value))) return null;
	const n = (value: unknown) => value as number;
	if (n(z) <= 0 || n(w) < 1 || n(h) < 1) return null;
	return {
		x: clamp(n(x), -MAX_REACH, MAX_REACH), y: clamp(n(y), -MAX_REACH, MAX_REACH), z: clamp(n(z), 0.01, 64),
		w: clamp(n(w), 1, MAX_SCREEN), h: clamp(n(h), 1, MAX_SCREEN),
		...(typeof following === 'string' && following && following.length <= 100 ? { following } : {})
	};
}

/** The room for a table's page: its path, without a trailing slash or query. */
export function tableRoom(table: string): string {
	return `/tables/${table}`;
}

/** A steady color for a connection, so a visitor keeps theirs if the room restarts. */
export function visitorColor(id: string): string {
	let hash = 0;
	for (const char of id) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
	return VISITOR_COLORS[hash % VISITOR_COLORS.length];
}

function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value));
}
