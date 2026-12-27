import { fediverseHandle, SITE_IDENTITY, type SiteIdentity } from '../identity';
import { blueskyWebsites, mastodonWebsites, type Follow } from '../following';

/*
 * Who Casey follows on Mastodon and Bluesky, kept so the people editor can offer them as it is
 * typed in, and so the public Following list has the feeds of their websites (following-feeds.ts). Both lists are public on their networks and read without signing in; the copy is read
 * again once a day.
 */
const KEY = 'people/follows.json';
/** Raised when a read keeps more than before, so an older copy is read again at once. */
const VERSION = 2;
const DAY = 86_400_000;
/** After a read that failed, how long before another is tried. */
const RETRY = 15 * 60_000;
const MASTODON_PAGES = 60;
const BLUESKY_PAGES = 100;
const BLUESKY_API = 'https://public.api.bsky.app/xrpc';

export interface FollowsFile {
	/** When both networks were last read. */
	fetchedAt: string;
	/** When a read was last tried, whether or not it worked. */
	triedAt?: string;
	/** `VERSION` when it was read. */
	version?: number;
	mastodon: Follow[];
	bluesky: Follow[];
}

export interface FollowsEnvironment {
	PUBLISHING_STATE?: R2Bucket;
}

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '');
const identity = (label: string, name: string, href: string, websites: string[]): Follow => ({ id: label.toLowerCase(), label, ...(name ? { name } : {}), href, count: 0, ...(websites.length ? { websites } : {}) });

/** Everyone the Mastodon account follows, by its server's public API. */
export async function mastodonFollows(handle: string, fetcher: typeof fetch = fetch): Promise<Follow[]> {
	const [, user, server] = handle.split('@');
	const origin = `https://${server}`;
	const lookup = await fetcher(`${origin}/api/v1/accounts/lookup?acct=${encodeURIComponent(user)}`, { headers: { accept: 'application/json' } });
	if (!lookup.ok) throw new Error(`Mastodon lookup returned ${lookup.status}`);
	const id = text(((await lookup.json()) as { id?: unknown }).id);
	if (!/^\d+$/.test(id)) throw new Error('Mastodon lookup gave no account');
	const follows: Follow[] = [];
	let next: string | undefined = `${origin}/api/v1/accounts/${id}/following?limit=80`;
	for (let page = 0; next && page < MASTODON_PAGES; page++) {
		const response: Response = await fetcher(next, { headers: { accept: 'application/json' } });
		if (!response.ok) throw new Error(`Mastodon following returned ${response.status}`);
		const accounts = (await response.json()) as { acct?: unknown; display_name?: unknown; url?: unknown; fields?: unknown }[];
		if (!Array.isArray(accounts)) break;
		for (const account of accounts) {
			const acct = text(account?.acct);
			if (!acct || /\s/.test(acct)) continue;
			// An account on the same server is named without it.
			const label = `@${acct.includes('@') ? acct : `${acct}@${server}`}`;
			follows.push(identity(label, text(account.display_name), text(account.url) || `${origin}/@${acct}`, mastodonWebsites(account.fields)));
		}
		// The next page is named in the Link header, and only followed on the same server.
		const link = /<([^>]+)>;\s*rel="next"/.exec(response.headers.get('link') ?? '')?.[1];
		next = link?.startsWith(`${origin}/api/v1/accounts/${id}/following?`) ? link : undefined;
	}
	return follows;
}

/** Everyone the Bluesky account follows, by the public AppView. */
export async function blueskyFollows(actor: string, fetcher: typeof fetch = fetch): Promise<Follow[]> {
	const follows: Follow[] = [];
	let cursor = '';
	for (let page = 0; page < BLUESKY_PAGES; page++) {
		const url = `${BLUESKY_API}/app.bsky.graph.getFollows?actor=${encodeURIComponent(actor)}&limit=100${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
		const response = await fetcher(url, { headers: { accept: 'application/json' } });
		if (!response.ok) throw new Error(`Bluesky follows returned ${response.status}`);
		const data = (await response.json()) as { follows?: { handle?: unknown; displayName?: unknown }[]; cursor?: unknown };
		for (const account of Array.isArray(data.follows) ? data.follows : []) {
			const handle = text(account?.handle);
			if (!handle || handle === 'handle.invalid' || /[\s@/]/.test(handle)) continue;
			follows.push(identity(`@${handle}`, text(account.displayName), `https://bsky.app/profile/${handle}`, blueskyWebsites(handle)));
		}
		cursor = text(data.cursor);
		if (!cursor) break;
	}
	return follows;
}

/** The accounts to read the follows of, from the site's own profile links. */
export function followSources(site: SiteIdentity = SITE_IDENTITY): { mastodon?: string; bluesky?: string } {
	const bluesky = site.profiles.map(({ href }) => /^https:\/\/bsky\.app\/profile\/([^/?#]+)/.exec(href)?.[1]).find(Boolean);
	return { mastodon: fediverseHandle(site), bluesky };
}

const isIdentity = (value: unknown): value is Follow => !!value && typeof value === 'object' && typeof (value as Follow).id === 'string' && typeof (value as Follow).label === 'string';
const list = (value: unknown) => (Array.isArray(value) ? value.filter(isIdentity) : []);

export async function readFollows(bucket: R2Bucket | undefined): Promise<FollowsFile | null> {
	if (!bucket) return null;
	try {
		const object = await bucket.get(KEY);
		if (!object) return null;
		const file = (await object.json()) as Partial<FollowsFile>;
		return { fetchedAt: text(file.fetchedAt), triedAt: text(file.triedAt) || undefined, version: file.version, mastodon: list(file.mastodon), bluesky: list(file.bluesky) };
	} catch (cause) {
		console.error('Follows read error:', cause);
		return null;
	}
}

/** Both lists as one, for the editor. */
export const allFollows = (file: FollowsFile | null): Follow[] => (file ? [...file.mastodon, ...file.bluesky] : []);

export interface FollowsSync {
	skipped?: 'no-bucket' | 'fresh' | 'tried';
	mastodon: number;
	bluesky: number;
	failed: string[];
	file: FollowsFile | null;
}

/**
 * Reads both lists again when the copy is a day old (or `force`). A network that can't be read
 * keeps the list it had, and the whole copy is tried again in a quarter of an hour, not at once.
 */
export async function syncFollows(env: FollowsEnvironment, options: { fetcher?: typeof fetch; now?: number; force?: boolean; site?: SiteIdentity } = {}): Promise<FollowsSync> {
	const { fetcher = fetch, now = Date.now(), force = false, site = SITE_IDENTITY } = options;
	const bucket = env.PUBLISHING_STATE;
	const kept = await readFollows(bucket);
	const result: FollowsSync = { mastodon: kept?.mastodon.length ?? 0, bluesky: kept?.bluesky.length ?? 0, failed: [], file: kept };
	if (!bucket) return { ...result, skipped: 'no-bucket' };
	const age = (when: string | undefined) => (when && Number.isFinite(Date.parse(when)) ? now - Date.parse(when) : Infinity);
	if (!force && kept?.version === VERSION && age(kept.fetchedAt) < DAY) return { ...result, skipped: 'fresh' };
	if (!force && age(kept?.triedAt) < RETRY) return { ...result, skipped: 'tried' };

	const sources = followSources(site);
	const read = async (network: 'mastodon' | 'bluesky', work: () => Promise<Follow[]>): Promise<Follow[]> => {
		try {
			return await work();
		} catch {
			// Nothing a network says goes in the logs; the list it had stands.
			result.failed.push(network);
			return kept?.[network] ?? [];
		}
	};
	const [mastodon, bluesky] = await Promise.all([
		read('mastodon', async () => (sources.mastodon ? mastodonFollows(sources.mastodon, fetcher) : [])),
		read('bluesky', async () => (sources.bluesky ? blueskyFollows(sources.bluesky, fetcher) : []))
	]);
	const stamp = new Date(now).toISOString();
	const file: FollowsFile = { fetchedAt: result.failed.length ? (kept?.fetchedAt ?? '') : stamp, triedAt: stamp, version: result.failed.length ? kept?.version : VERSION, mastodon, bluesky };
	await bucket.put(KEY, JSON.stringify(file), { httpMetadata: { contentType: 'application/json' } });
	return { mastodon: mastodon.length, bluesky: bluesky.length, failed: result.failed, file };
}
