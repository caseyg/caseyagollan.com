/** Readable names in the search index for people a post only names by a social address, such as "In reply to https://bsky.app/profile/did:plc:…". */
import { replyUsername } from '../src/lib/utils/post-details';

const PROFILES = 'https://public.api.bsky.app/xrpc/app.bsky.actor.getProfiles';
/** As many accounts as Bluesky answers for at once. */
const BATCH = 25;
const DID = /did:(?:plc:[a-z2-7]{24}|web:[a-z0-9.-]*[a-z0-9])/g;
const ADDRESS = /https?:\/\/[^\s<>"']+/g;
const BLUESKY_DID = /^https?:\/\/bsky\.app\/profile\/(did:[a-z0-9:.-]+)(?:\/post\/[^/]+)?\/?$/;

/** The accounts on Bluesky that a text links to by id. */
export function accountsIn(text: string): string[] {
	return [...text.matchAll(/bsky\.app\/profile\/(did:[^\s/"'<>)\]]+)/g)].flatMap(([, id]) => id.match(DID) ?? []);
}

/** Today's handle of each account, by its id. An account that is gone, or that Bluesky didn't answer for, is left out: the build goes on without it. */
export async function blueskyHandles(accounts: Iterable<string>, fetcher: typeof fetch = fetch): Promise<Map<string, string>> {
	const ids = [...new Set(accounts)];
	const handles = new Map<string, string>();
	await Promise.all(Array.from({ length: Math.ceil(ids.length / BATCH) }, async (_, i) => {
		const query = new URLSearchParams(ids.slice(i * BATCH, (i + 1) * BATCH).map((id) => ['actors', id]));
		try {
			const response = await fetcher(`${PROFILES}?${query}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(10_000) });
			if (!response.ok) throw new Error(`answered ${response.status}`);
			const { profiles = [] } = (await response.json()) as { profiles?: { did: string; handle: string }[] };
			for (const { did, handle } of profiles) if (handle && handle !== 'handle.invalid') handles.set(did, handle);
		} catch (error) {
			console.warn(`Bluesky handles: ${error instanceof Error ? error.message : error}; some addresses stay unnamed.`);
		}
	}));
	return handles;
}

/** A page's HTML with every post on Bluesky or Mastodon that its words name by address named by whose it is. Links keep where they go. */
export function namedAddresses(html: string, handles: ReadonlyMap<string, string>): string {
	return html.replace(/<[^>]*>|[^<]+/g, (piece) => {
		if (piece.startsWith('<')) return piece;
		return piece.replace(ADDRESS, (found) => {
			const address = found.replace(/[.,;:!?)\]]+$/, '');
			const account = BLUESKY_DID.exec(address)?.[1];
			const name = account ? (handles.has(account) ? `@${handles.get(account)}` : 'a Bluesky post') : replyUsername(address);
			return name + found.slice(address.length);
		});
	});
}
