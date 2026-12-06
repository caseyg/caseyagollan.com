import { isHandle } from '../people';
import { profileSites, type ProfileLinks } from '../people-profile-links';

/*
 * The sites each account's own profile names, kept so the people editor can suggest a person's
 * site for them. Profiles are public and read without signing in: Bluesky's twenty-five at a time,
 * a Mastodon account from its own server. A batch is read each time the editor asks, until every
 * account has been; each is read again after a month.
 */
const KEY = 'people/profiles.json';
const AGE = 30 * 86_400_000;
const BLUESKY_API = 'https://public.api.bsky.app/xrpc';
const BLUESKY_BATCH = 25;
/** A Worker's request may make only so many of its own. */
const BLUESKY_BATCHES = 2;
const MASTODON_BATCH = 20;
const WAIT = 5000;

export interface ProfilesFile {
	profiles: Record<string, ProfileLinks>;
}

export interface ProfilesEnvironment {
	PUBLISHING_STATE?: R2Bucket;
}

const text = (value: unknown) => (typeof value === 'string' ? value : '');

export async function readProfiles(bucket: R2Bucket | undefined): Promise<ProfilesFile> {
	if (!bucket) return { profiles: {} };
	try {
		const object = await bucket.get(KEY);
		const file = object ? ((await object.json()) as Partial<ProfilesFile>) : null;
		return { profiles: file?.profiles && typeof file.profiles === 'object' ? file.profiles : {} };
	} catch (cause) {
		console.error('Profiles read error:', cause);
		return { profiles: {} };
	}
}

const mastodonParts = (handle: string) => {
	const [name, server] = handle.slice(1).split('@');
	return server ? { name, server } : undefined;
};

/** One Mastodon account's sites, from its own server. Null when the server won't say. */
export async function mastodonProfile(handle: string, fetcher: typeof fetch = fetch): Promise<Omit<ProfileLinks, 'at'> | null> {
	const parts = mastodonParts(handle);
	if (!parts) return null;
	try {
		const response = await fetcher(`https://${parts.server}/api/v1/accounts/lookup?acct=${encodeURIComponent(parts.name)}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(WAIT) });
		if (!response.ok) return null;
		const account = (await response.json()) as { note?: unknown; fields?: { value?: unknown; verified_at?: unknown }[] };
		const fields = Array.isArray(account.fields) ? account.fields : [];
		const own = profileSites(...fields.filter((field) => field.verified_at).map((field) => text(field.value)));
		// The account's own server is where it lives, not a site of the person's.
		const sites = profileSites(...fields.map((field) => text(field.value)), text(account.note)).filter((site) => site !== parts.server);
		return { sites, ...(own.length ? { own } : {}) };
	} catch {
		return null;
	}
}

/** Up to twenty-five Bluesky accounts' sites, by handle. Accounts the network doesn't answer for are left out. */
export async function blueskyProfiles(handles: string[], fetcher: typeof fetch = fetch): Promise<Map<string, Omit<ProfileLinks, 'at'>>> {
	const found = new Map<string, Omit<ProfileLinks, 'at'>>();
	if (!handles.length) return found;
	try {
		const query = handles.map((handle) => `actors=${encodeURIComponent(handle.slice(1))}`).join('&');
		const response = await fetcher(`${BLUESKY_API}/app.bsky.actor.getProfiles?${query}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(WAIT) });
		if (!response.ok) return found;
		const { profiles } = (await response.json()) as { profiles?: { handle?: unknown; description?: unknown; website?: unknown }[] };
		for (const profile of Array.isArray(profiles) ? profiles : []) {
			const handle = `@${text(profile.handle).toLowerCase()}`;
			if (handle.length > 1) found.set(handle, { sites: profileSites(text(profile.website), text(profile.description)) });
		}
	} catch {
		/* Nothing read this time. */
	}
	return found;
}

export interface ProfilesSync {
	file: ProfilesFile;
	/** Accounts still to read. */
	remaining: number;
}

/**
 * Reads the next batch of profiles among `handles` that were never read or are a month old, and
 * keeps them. An account that couldn't be read is kept as naming nothing, so it isn't asked for
 * again each time.
 */
export async function syncProfiles(env: ProfilesEnvironment, handles: string[], options: { fetcher?: typeof fetch; now?: number } = {}): Promise<ProfilesSync> {
	const now = options.now ?? Date.now();
	const fetcher = options.fetcher ?? fetch;
	const file = await readProfiles(env.PUBLISHING_STATE);
	const due = [...new Set(handles.map((handle) => handle.toLowerCase()).filter(isHandle))].filter((handle) => !(now - (file.profiles[handle]?.at ?? 0) < AGE));
	if (!due.length || !env.PUBLISHING_STATE) return { file, remaining: env.PUBLISHING_STATE ? 0 : due.length };
	const mastodon = due.filter((handle) => mastodonParts(handle)).slice(0, MASTODON_BATCH);
	const bluesky = due.filter((handle) => !mastodonParts(handle)).slice(0, BLUESKY_BATCH * BLUESKY_BATCHES);
	const batches = Array.from({ length: Math.ceil(bluesky.length / BLUESKY_BATCH) }, (_, at) => bluesky.slice(at * BLUESKY_BATCH, (at + 1) * BLUESKY_BATCH));
	const [fromMastodon, fromBluesky] = await Promise.all([Promise.all(mastodon.map((handle) => mastodonProfile(handle, fetcher))), Promise.all(batches.map((batch) => blueskyProfiles(batch, fetcher)))]);
	const profiles = { ...file.profiles };
	mastodon.forEach((handle, at) => (profiles[handle] = { ...(fromMastodon[at] ?? { sites: [] }), at: now }));
	batches.forEach((batch, at) => batch.forEach((handle) => (profiles[handle] = { ...(fromBluesky[at].get(handle) ?? { sites: [] }), at: now })));
	const next = { profiles };
	try {
		await env.PUBLISHING_STATE.put(KEY, JSON.stringify(next), { httpMetadata: { contentType: 'application/json' } });
	} catch (cause) {
		console.error('Profiles write error:', cause);
		return { file, remaining: due.length };
	}
	return { file: next, remaining: due.length - mastodon.length - bluesky.length };
}
