/**
 * Who else is on this table, shared between `TablePresence` (which holds the connection to the
 * table's room) and the table's page, which shows the others what it sees and follows what they
 * see (`tables/canvas/follow.ts`).
 *
 * Only ever written in the browser, so nothing here is shared between visitors on the server.
 */
import type { Visitor, VisitorView } from './presence';

class Here {
	/** This page's own connection, while it has one. */
	self = $state('');
	/** Everyone else on the page, by connection. */
	others = $state<Record<string, Visitor>>({});
	/** What this page sees of its table, for the others. */
	view = $state.raw<VisitorView | null>(null);
	/** Whose view this page is following. */
	following = $state('');
	/** Follows someone's view, or stops when it is already theirs; set by a page that can. */
	follow = $state.raw<((id: string) => void) | null>(null);
}

export const here = new Here();

/** One of the others whose view can be followed, as the controls show them. */
export interface Followable {
	id: string;
	color: string;
	following: boolean;
}

/** The others who have said what they see, in a steady order. */
export function followable(others: Record<string, Visitor>, following: string): Followable[] {
	return Object.entries(others).filter(([, visitor]) => visitor.view).sort(([a], [b]) => (a < b ? -1 : 1)).map(([id, visitor]) => ({ id, color: visitor.color, following: id === following }));
}

/**
 * Whether to stop following because the person followed has started following this page: two
 * views following each other would only drift. Whoever was following first gives way, so
 * `mutual` is whether they were already following this page when it began following them.
 */
export function yields(leader: Visitor | undefined, self: string, mutual: boolean): boolean {
	return !mutual && !!self && leader?.view?.following === self;
}
