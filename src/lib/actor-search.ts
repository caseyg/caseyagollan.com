import { isHandle } from './subscribe-address';

/** An AT Protocol account to offer while its handle is being typed. */
export interface Actor {
	handle: string;
	name?: string;
	avatar?: string;
}

/**
 * What to search accounts for, or nothing. An @ inside means an email address, which is never sent;
 * one letter matches too many people to be worth asking about.
 */
export function actorQuery(typed: string): string {
	const query = typed.trim().replace(/^@/, '');
	return isHandle(typed) && query.length > 1 ? query : '';
}

/** Accounts whose handle or name begins like this, from Bluesky's public search. */
export async function searchActors(query: string, { signal, fetcher = fetch }: { signal?: AbortSignal; fetcher?: typeof fetch } = {}): Promise<Actor[]> {
	if (!query) return [];
	const url = `https://public.api.bsky.app/xrpc/app.bsky.actor.searchActorsTypeahead?limit=5&q=${encodeURIComponent(query)}`;
	const response = await fetcher(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
	if (!response.ok) throw new Error(`Account search failed (HTTP ${response.status})`);
	const { actors = [] } = (await response.json()) as { actors?: { handle: string; displayName?: string; avatar?: string }[] };
	return actors
		.filter((actor) => actor.handle !== 'handle.invalid')
		.map(({ handle, displayName, avatar }) => ({ handle, name: displayName && displayName.trim() !== handle ? displayName.trim() || undefined : undefined, avatar: avatar?.replace('/img/avatar/', '/img/avatar_thumbnail/') }));
}
