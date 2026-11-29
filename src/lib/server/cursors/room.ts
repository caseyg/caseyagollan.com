import { Server, type Connection, type ConnectionContext, type WSMessage } from 'partyserver';
import { cursorColor, parseClientMessage, ROOM_CAPACITY, type Cursor, type ServerMessage } from '../../cursors';
import { CALL_CAPACITY, CALL_ROLE_HEADER, parseCallMessage, type CallMember, type CallRole, type CallServerMessage } from '../../call';

/** Messages one connection may send per second before the rest are dropped. */
const MESSAGES_PER_SECOND = 40;

/** A call connection's place: who the Worker says it is, and how they are on the call once they have joined. */
interface CallSeat {
	call: true;
	role: CallRole;
	member?: CallMember;
}

const CURSOR = 'cursor', CALL = 'call';
const seated = (connection: Connection): CallSeat | null => ((connection.state as CallSeat | null)?.call ? (connection.state as CallSeat) : null);

/**
 * One page's live cursors and cursor chat, and on a table's page its call. Each visitor is a
 * WebSocket; their cursor is kept on the connection itself, so it survives the object hibernating
 * between messages, and nothing is written to storage. A message from one visitor goes to everyone
 * else on the page.
 *
 * A call is a second kind of connection to the same room (`?call=1`), opened only by people the
 * Worker has let in (`cursors/route.ts`: the owner, or a guest holding an invitation), and kept
 * apart from the cursors by a tag. The room says who is on the call and passes their browsers'
 * offers to each other (`$lib/call`); the call itself goes between the browsers.
 */
export class CursorRoom extends Server {
	static options = { hibernate: true };

	/** Per-connection message budget for the current second. Lost on hibernation, which is fine. */
	#budget = new Map<string, { second: number; count: number }>();

	getConnectionTags(_connection: Connection, context: ConnectionContext) {
		return [context.request.headers.get(CALL_ROLE_HEADER) ? CALL : CURSOR];
	}

	onConnect(connection: Connection, context: ConnectionContext) {
		const role = context.request.headers.get(CALL_ROLE_HEADER);
		if (role === 'owner' || role === 'guest') return this.#callConnect(connection as Connection<CallSeat>, role);
		if ([...this.getConnections(CURSOR)].length > ROOM_CAPACITY) {
			connection.close(1013, 'This page is full');
			return;
		}
		const cursor: Cursor = { color: cursorColor(connection.id) };
		connection.setState(cursor);

		const cursors: Record<string, Cursor> = {};
		for (const other of this.getConnections<Cursor>(CURSOR)) {
			if (other.id !== connection.id && other.state) cursors[other.id] = other.state as Cursor;
		}
		send(connection, { type: 'sync', self: connection.id, cursors });
		// Others learn of a visitor once they move or, on a table, say what they see; until then there is nothing to show.
	}

	onMessage(connection: Connection, raw: WSMessage) {
		if (!this.#allow(connection.id)) return;
		if (seated(connection)) return this.#callMessage(connection as Connection<CallSeat>, raw);
		const message = parseClientMessage(raw);
		const current = connection.state as Cursor | null;
		if (!message || !current) return;

		let next: Cursor;
		if (message.type === 'move') next = { ...current, position: { x: message.x, y: message.y } };
		else if (message.type === 'leave') next = { ...current, position: undefined };
		else if (message.type === 'view') next = { ...current, view: message.view };
		else next = { ...current, message: message.message || undefined };

		connection.setState(next);
		this.#tell(CURSOR, { type: 'update', id: connection.id, cursor: next }, connection.id);
	}

	onClose(connection: Connection) {
		this.#budget.delete(connection.id);
		const seat = seated(connection);
		if (!seat) return this.#tell(CURSOR, { type: 'remove', id: connection.id }, connection.id);
		if (seat.member) this.#tell(CALL, { type: 'call:left', id: connection.id }, connection.id);
	}

	onError(connection: Connection) {
		this.onClose(connection);
	}

	/** Everyone who has joined the call, by connection. */
	#members(): Record<string, CallMember> {
		const members: Record<string, CallMember> = {};
		for (const other of this.getConnections<CallSeat>(CALL)) {
			const member = seated(other)?.member;
			if (member) members[other.id] = member;
		}
		return members;
	}

	/** Someone let in by the Worker opens the page: they are told who is on the call, and may join it. */
	#callConnect(connection: Connection<CallSeat>, role: CallRole) {
		connection.setState({ call: true, role });
		const members = this.#members();
		delete members[connection.id];
		send(connection, { type: 'call:sync', self: connection.id, role, members });
	}

	#callMessage(connection: Connection<CallSeat>, raw: WSMessage) {
		const message = parseCallMessage(raw);
		const seat = seated(connection);
		if (!message || !seat) return;
		if (message.type === 'call:join') {
			if (!seat.member && Object.keys(this.#members()).length >= CALL_CAPACITY) return send(connection, { type: 'call:full' });
			// The name is theirs to give; who they are (the owner, a guest) is the Worker's word alone.
			const member: CallMember = { name: message.name, role: seat.role, audio: message.audio, video: message.video, ...(message.cursor ? { cursor: message.cursor } : {}) };
			connection.setState({ ...seat, member });
			return this.#tell(CALL, { type: 'call:member', id: connection.id, member }, connection.id);
		}
		if (!seat.member) return;
		if (message.type === 'call:state') {
			const member: CallMember = { ...seat.member, audio: message.audio, video: message.video, cursor: message.cursor };
			connection.setState({ ...seat, member });
			return this.#tell(CALL, { type: 'call:member', id: connection.id, member }, connection.id);
		}
		if (message.type === 'call:leave') {
			connection.setState({ call: true, role: seat.role });
			return this.#tell(CALL, { type: 'call:left', id: connection.id }, connection.id);
		}
		// An offer, answer or network path, passed on to the one person it is for, if they are on the call.
		const to = this.getConnection(message.to);
		if (to && seated(to)?.member) send(to, { type: 'call:signal', from: connection.id, signal: message.signal });
	}

	/** Sends to every connection of one kind but `except`. */
	#tell(tag: string, message: ServerMessage | CallServerMessage, except?: string) {
		const text = JSON.stringify(message);
		for (const connection of this.getConnections(tag)) if (connection.id !== except) connection.send(text);
	}

	#allow(id: string) {
		const second = Math.floor(Date.now() / 1000);
		const entry = this.#budget.get(id);
		if (!entry || entry.second !== second) {
			this.#budget.set(id, { second, count: 1 });
			return true;
		}
		entry.count += 1;
		return entry.count <= MESSAGES_PER_SECOND;
	}
}

function send(connection: Connection, message: ServerMessage | CallServerMessage) {
	connection.send(JSON.stringify(message));
}
