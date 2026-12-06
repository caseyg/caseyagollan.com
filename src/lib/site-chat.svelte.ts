/** What the site-wide chat (`SiteChat`, in the root layout) keeps between pages. */

/** Beside the page, or in a window over its corner. (Full screen is the chat's own page, /chat.) */
export type ChatPlacement = 'sidebar' | 'floating';

class SiteChatState {
	/** The last page Casey was on that wasn't /chat: where leaving full screen goes back to. */
	lastPage: string | null = null;
	/** Asked from a /chat page that is leaving full screen: open this chat beside (or over) the page. */
	dock = $state<{ placement?: ChatPlacement; thread?: string; draft?: string } | null>(null);
	/** What was written in the composer when the chat changed place, for the next composer to take up. */
	draft = '';
}

export const siteChat = new SiteChatState();

/** The words carried over from the composer the chat just left, once. */
export function takeDraft(): string {
	const draft = siteChat.draft;
	siteChat.draft = '';
	return draft;
}

/**
 * A /chat page leaving full screen: asks the site-wide chat to open `thread` in `placement`, and
 * returns the page to go to (the one Casey came from, or home).
 */
export function leaveFullScreen(placement: ChatPlacement, thread?: string, draft?: string): string {
	siteChat.dock = { placement, thread, draft };
	return siteChat.lastPage ?? '/';
}

/**
 * A /chat page following one of its chat's pages (`ChatVisits`): asks the site-wide chat to open
 * `thread` on the page being gone to, where it last sat (beside the page or over its corner).
 */
export function bringChat(thread: string, draft?: string): void {
	siteChat.dock = { thread, draft };
}
