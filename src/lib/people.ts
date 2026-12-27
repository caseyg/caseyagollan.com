// People across sites. An account on Bluesky, an account on Mastodon and a domain can all be one
// person: the owner groups them and names the group, and every table that counts people counts the
// group as one. Pure and client-safe; the saved groups are public, since the stats pages show them.

/** One person: a name and the accounts and sites that are theirs. */
export interface Person {
	id: string;
	name: string;
	/** Accounts as handles (`@name@server`, `@name.bsky.social`) and sites (`example.com`, `github.com/name`), lower case. */
	members: string[];
}

export interface PeopleMap {
	people: Person[];
	/** Suggested merges the owner turned down, by their key. Never sent to visitors. */
	dismissed?: string[];
}

/** An account or site as the posts know it, for the editor and for suggestions. */
export interface Identity {
	/** Its member spelling: lower case. */
	id: string;
	/** As written. */
	label: string;
	/** The name its owner goes by there. */
	name?: string;
	href?: string;
	/** Posts that answer it. */
	count: number;
	/** Posts that link to it, for a site the posts link to. */
	links?: number;
	/** Sites an account's own profile names. */
	sites?: string[];
	/** Those of them the network checked link back to the account. */
	own?: string[];
}

export interface Suggestion {
	/** Stable for the same members, so one turned down stays down. */
	key: string;
	/** A name to start from. */
	name: string;
	members: string[];
	/** The person some of the members already belong to: merging adds the rest to it. */
	person?: string;
	/** What the members share. */
	reasons: SuggestionReason[];
}

export type SuggestionReason = 'handle' | 'name' | 'domain' | 'profile';

export const EMPTY_PEOPLE: PeopleMap = { people: [] };

/** More accounts than this naming one site in their profiles, and it is a service they share. */
const PROFILE_SHARED = 3;
const MAX_PEOPLE = 2000;
const MAX_MEMBERS = 50;
const MAX_LENGTH = 200;

export const isHandle = (member: string) => member.startsWith('@');

/** Hosts where an address's first folder, not the host, says whose it is. */
const SHARED_HOSTS = new Set(['github.com', 'gitlab.com', 'codeberg.org', 'are.na', 'medium.com', 'youtube.com', 'vimeo.com', 'soundcloud.com', 'twitter.com', 'x.com', 'instagram.com', 'threads.net', 'tumblr.com', 'linkedin.com', 'flickr.com', 'bandcamp.com']);
/** Hosts that give each person a name in front. */
const HOSTING = ['github.io', 'substack.com', 'medium.com', 'tumblr.com', 'wordpress.com', 'bearblog.dev', 'neocities.org', 'blogspot.com', 'bandcamp.com', 'micro.blog', 'write.as', 'ghost.io', 'netlify.app', 'vercel.app', 'pages.dev'];
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'ac', 'gov', 'edu']);

const bareHost = (host: string) => host.toLowerCase().replace(/^www\./, '').replace(/\.$/, '');

/**
 * Whose site an address is on, as a member: its host, or host and first folder on a host many
 * people share (`github.com/name`). Undefined for anything that isn't a web address.
 */
export function siteOf(address: string): string | undefined {
	try {
		const url = new URL(address);
		if (url.protocol !== 'https:' && url.protocol !== 'http:') return undefined;
		const host = bareHost(url.hostname);
		if (!host.includes('.')) return undefined;
		if (!SHARED_HOSTS.has(host)) return host;
		const folder = url.pathname.split('/').filter(Boolean)[0]?.toLowerCase();
		return folder ? `${host}/${folder}` : host;
	} catch {
		return undefined;
	}
}

/** A member as typed by the owner: a handle, a domain or an address. Null when it is none of them. */
export function cleanMember(value: unknown): string | null {
	if (typeof value !== 'string') return null;
	const text = value.trim().toLowerCase();
	if (!text || text.length > MAX_LENGTH || /\s/.test(text)) return null;
	if (isHandle(text)) return /^@[^@\s/]+(@[^@\s/]+\.[^@\s/]+)?$/.test(text) ? text : null;
	if (/^https?:\/\//.test(text)) return siteOf(text) ?? null;
	return siteOf(`https://${text}`) ?? null;
}

const slug = (name: string) =>
	name
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 60);

/** An id no other person has, made from the name. */
export function personId(name: string, taken: Iterable<string>): string {
	const used = new Set(taken);
	const base = slug(name) || 'person';
	let id = base;
	for (let n = 2; used.has(id); n++) id = `${base}-${n}`;
	return id;
}

/** What was saved or sent, as a map that can be trusted: every member in one person only, nothing oversized. */
export function cleanPeopleMap(value: unknown): PeopleMap {
	const source = value && typeof value === 'object' ? (value as { people?: unknown; dismissed?: unknown }) : {};
	const people: Person[] = [];
	const ids = new Set<string>();
	const taken = new Set<string>();
	for (const item of Array.isArray(source.people) ? source.people.slice(0, MAX_PEOPLE) : []) {
		if (!item || typeof item !== 'object') continue;
		const { id, name, members } = item as Record<string, unknown>;
		const cleanName = typeof name === 'string' ? name.replace(/\s+/g, ' ').trim().slice(0, MAX_LENGTH) : '';
		const own: string[] = [];
		for (const member of Array.isArray(members) ? members.slice(0, MAX_MEMBERS) : []) {
			const clean = cleanMember(member);
			if (clean && !taken.has(clean)) {
				taken.add(clean);
				own.push(clean);
			}
		}
		if (!own.length) continue;
		const label = cleanName || own[0];
		const cleanId = typeof id === 'string' && /^[a-z0-9-]{1,80}$/.test(id) && !ids.has(id) ? id : personId(label, ids);
		ids.add(cleanId);
		people.push({ id: cleanId, name: label, members: own });
	}
	const dismissed = Array.isArray(source.dismissed) ? [...new Set(source.dismissed.filter((key): key is string => typeof key === 'string' && key.length <= 2000))].slice(0, MAX_PEOPLE) : [];
	return dismissed.length ? { people, dismissed } : { people };
}

/** What visitors get: the groups, not what the owner turned down. */
export const publicPeople = (map: PeopleMap): PeopleMap => ({ people: map.people });

/** Each member's person. */
export function personIndex(map: PeopleMap): Map<string, Person> {
	const index = new Map<string, Person>();
	for (const person of map.people) for (const member of person.members) index.set(member, person);
	return index;
}

/** The short name a handle or site turns on: `kissane` for `@kissane@mstdn.social`, `@kissane.bsky.social` and `kissane.net`. */
export function memberStem(member: string): string {
	let stem: string;
	if (isHandle(member)) {
		const [name, server] = member.slice(1).split('@');
		// A Bluesky handle is a domain: its first label is the name, whoever hosts it.
		stem = server ? name : name.split('.')[0];
	} else {
		const [host, folder] = member.split('/');
		if (folder) stem = folder.replace(/^@/, '');
		else {
			const labels = host.split('.');
			const hosted = HOSTING.find((suffix) => host.endsWith(`.${suffix}`));
			if (hosted) stem = labels[labels.length - hosted.split('.').length - 1];
			else if (labels.length > 2 && labels[labels.length - 1].length === 2 && SECOND_LEVEL.has(labels[labels.length - 2])) stem = labels[labels.length - 3];
			else stem = labels[labels.length - 2];
		}
	}
	return (stem ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

/** The domain a member is or stands on, for matching a Bluesky handle that is a site's own domain. */
function memberDomain(member: string): string | undefined {
	if (!isHandle(member)) return member.includes('/') ? undefined : member;
	const [name, server] = member.slice(1).split('@');
	if (server || !name.includes('.')) return undefined;
	return /\.(bsky\.social|myatproto\.social|blacksky\.app|bsky\.team)$/.test(name) ? undefined : name;
}

const nameKey = (name: string | undefined) => {
	const key = (name ?? '')
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^\p{L}\p{N} ]/gu, '')
		.replace(/\s+/g, ' ')
		.trim();
	// One short word is too common a name to mean the same person.
	return key.length >= 5 && key.includes(' ') ? key : '';
};

/**
 * Likely merges: accounts and sites that share a short handle, a domain or a name, and aren't one
 * person already. A group that touches one person offers to add the rest to them; one that touches
 * two is left for the owner. Most posts first.
 */
export function suggestMerges(identities: Identity[], map: PeopleMap): Suggestion[] {
	const index = personIndex(map);
	const dismissed = new Set(map.dismissed ?? []);
	const known = new Map(identities.map((identity) => [identity.id, identity]));
	// Members of saved people take part even when no post answers them yet.
	for (const person of map.people) for (const member of person.members) if (!known.has(member)) known.set(member, { id: member, label: member, name: person.name, count: 0 });

	// Union-find over everything known, joined by each shared key.
	const parent = new Map<string, string>();
	const find = (id: string): string => {
		let root = id;
		while (parent.get(root) !== root) root = parent.get(root)!;
		parent.set(id, root);
		return root;
	};
	const reasons = new Map<string, Set<SuggestionReason>>();
	for (const id of known.keys()) parent.set(id, id);
	const join = (keys: (identity: Identity) => string | undefined, reason: SuggestionReason) => {
		const first = new Map<string, string>();
		for (const identity of known.values()) {
			const key = keys(identity);
			if (!key) continue;
			const other = first.get(key);
			if (other === undefined) first.set(key, identity.id);
			else {
				for (const id of [other, identity.id]) reasons.set(id, (reasons.get(id) ?? new Set()).add(reason));
				parent.set(find(identity.id), find(other));
			}
		}
	};
	join(({ id }) => {
		const stem = memberStem(id);
		return stem.length >= 3 ? stem : undefined;
	}, 'handle');
	join(({ id }) => memberDomain(id), 'domain');
	join(({ name }) => nameKey(name) || undefined, 'name');

	// A site or another account that an account's own profile names is theirs when the posts know it
	// (answered or linked to), or when the network checked it links back. A site many accounts name is a service, not anyone's.
	const naming = new Map<string, number>();
	for (const identity of identities) for (const site of new Set(identity.sites ?? [])) naming.set(site, (naming.get(site) ?? 0) + 1);
	for (const identity of identities) {
		for (const site of new Set(identity.sites ?? [])) {
			if (site === identity.id || (naming.get(site) ?? 0) > PROFILE_SHARED) continue;
			if (!known.has(site)) {
				if (!identity.own?.includes(site)) continue;
				known.set(site, { id: site, label: site, ...(isHandle(site) ? {} : { href: `https://${site}` }), count: 0 });
				parent.set(site, site);
			}
			for (const id of [site, identity.id]) reasons.set(id, (reasons.get(id) ?? new Set()).add('profile'));
			parent.set(find(site), find(identity.id));
		}
	}

	const groups = new Map<string, Identity[]>();
	for (const identity of known.values()) {
		const root = find(identity.id);
		groups.set(root, [...(groups.get(root) ?? []), identity]);
	}
	const suggestions: (Suggestion & { count: number })[] = [];
	for (const group of groups.values()) {
		if (group.length < 2) continue;
		const persons = new Set(group.map(({ id }) => index.get(id)?.id).filter(Boolean));
		if (persons.size > 1) continue;
		const person = [...persons][0];
		// Already one person: nothing to suggest.
		if (person && group.every(({ id }) => index.has(id))) continue;
		const members = group.toSorted((a, b) => b.count - a.count || a.id.localeCompare(b.id));
		const key = members
			.map(({ id }) => id)
			.sort()
			.join(' ');
		if (dismissed.has(key)) continue;
		// Accounts only followed or linked to are offered when typed, not as merges of their own.
		if (!members.some(({ count }) => count > 0)) continue;
		// The busiest account's name, but a full name before a single word.
		const named = members.find(({ name }) => name?.trim().includes(' ')) ?? members.find(({ name }) => name?.trim());
		suggestions.push({
			key,
			name: (person && map.people.find(({ id }) => id === person)?.name) || named?.name?.trim() || members[0].label,
			members: members.map(({ id }) => id),
			...(person ? { person } : {}),
			reasons: [...new Set(members.flatMap(({ id }) => [...(reasons.get(id) ?? [])]))],
			count: members.reduce((sum, { count }) => sum + count, 0)
		});
	}
	return suggestions.sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map(({ count: _count, ...suggestion }) => suggestion);
}

/* Changes to the map. Each answers a new map; a member only ever belongs to one person. */

const without = (map: PeopleMap, members: string[]): Person[] => {
	const gone = new Set(members);
	return map.people.map((person) => ({ ...person, members: person.members.filter((member) => !gone.has(member)) })).filter((person) => person.members.length);
};

/** Makes one person of these members, or adds them to `into`. Members leave whoever had them. */
export function mergeMembers(map: PeopleMap, members: string[], name: string, into?: string): PeopleMap {
	const clean = [...new Set(members.map(cleanMember).filter((member): member is string => !!member))];
	if (!clean.length) return map;
	const target = into ? map.people.find((person) => person.id === into) : undefined;
	const others = target ? clean.filter((member) => !target.members.includes(member)) : clean;
	const people = without(map, others);
	if (target) {
		const kept = people.find((person) => person.id === target.id);
		if (kept) kept.members = [...kept.members, ...others];
		else people.push({ ...target, members: clean });
		return { ...map, people };
	}
	const label = name.replace(/\s+/g, ' ').trim() || clean[0];
	return { ...map, people: [...people, { id: personId(label, people.map(({ id }) => id)), name: label, members: clean }] };
}

/** What accepting a suggestion does to one part of a person. */
export type Change = 'added' | 'changed' | 'removed';

/** What the owner changed on a suggestion before accepting it. */
export interface SuggestionEdits {
	/** The name typed over the one it starts from. */
	name?: string;
	/** Members taken off it: a new one is left out, one the person already has is removed from them. */
	out?: string[];
}

export interface SuggestionDiff {
	name: string;
	/** The name the person has now, when accepting changes it. */
	was?: string;
	nameChange?: Exclude<Change, 'removed'>;
	/** The person's own accounts and sites first, as they stand, then those that would be added. */
	members: { id: string; change?: Change }[];
}

/** A suggestion set against the map: what accepting it adds, changes and removes, and what stays. */
export function suggestionDiff(map: PeopleMap, suggestion: Suggestion, { name, out = [] }: SuggestionEdits = {}): SuggestionDiff {
	const person = suggestion.person ? map.people.find(({ id }) => id === suggestion.person) : undefined;
	const own = person?.members ?? [];
	const added = suggestion.members.filter((member) => !own.includes(member) && !out.includes(member)).map((id) => ({ id, change: 'added' as const }));
	if (!person) return { name: name ?? suggestion.name, nameChange: 'added', members: added };
	const renamed = !!name?.trim() && name.trim() !== person.name;
	return {
		name: name ?? person.name,
		...(renamed ? { was: person.name, nameChange: 'changed' as const } : {}),
		members: [...own.map((id) => (out.includes(id) ? { id, change: 'removed' as const } : { id })), ...added]
	};
}

/** Does what `suggestionDiff` shows. With a member taken off, the same accounts aren't suggested again. */
export function acceptSuggestion(map: PeopleMap, suggestion: Suggestion, edits: SuggestionEdits = {}): PeopleMap {
	const diff = suggestionDiff(map, suggestion, edits);
	const changed = (change: Change) => diff.members.filter((member) => member.change === change).map(({ id }) => id);
	const existing = map.people.some(({ id }) => id === suggestion.person) ? suggestion.person : undefined;
	let next = mergeMembers(map, changed('added'), diff.name, existing);
	for (const member of changed('removed')) next = removeMember(next, member);
	if (existing && diff.nameChange) next = renamePerson(next, existing, diff.name.trim());
	return edits.out?.length ? dismissSuggestion(next, suggestion.key) : next;
}

export const removeMember = (map: PeopleMap, member: string): PeopleMap => ({ ...map, people: without(map, [member]) });

export const renamePerson = (map: PeopleMap, id: string, name: string): PeopleMap => ({ ...map, people: map.people.map((person) => (person.id === id ? { ...person, name } : person)) });

/** Takes the group apart; its accounts stand alone again. */
export const removePerson = (map: PeopleMap, id: string): PeopleMap => ({ ...map, people: map.people.filter((person) => person.id !== id) });

export const dismissSuggestion = (map: PeopleMap, key: string): PeopleMap => ({ ...map, dismissed: [...new Set([...(map.dismissed ?? []), key])] });

export const samePeople = (a: PeopleMap, b: PeopleMap) => JSON.stringify([a.people, a.dismissed ?? []]) === JSON.stringify([b.people, b.dismissed ?? []]);

/** Where the saved groups are read and written. */
export const PEOPLE_API = '/api/people';
/** The page that edits them, and the page of figures. */
export const PEOPLE_EDIT = '/posts/stats/people/edit';
export const PEOPLE_STATS = '/posts/stats/people';

/** Who Casey follows, and the sites the posts link to: what the editor offers as it is typed in. */
export const PEOPLE_FOLLOWS_API = '/api/people/follows';
/** The sites the accounts' own profiles name. */
export const PEOPLE_PROFILES_API = '/api/people/profiles';
/** The stats with people in them, and the groups, for the owner. */
export const PEOPLE_STATS_API = '/api/people/stats';

/**
 * What a field offers for the words typed so far: accounts and sites whose handle, address or name
 * holds them, those the posts answer first, then those they link to most, then the rest by name.
 */
export function offerMembers(known: Identity[], typed: string, limit = 40): Identity[] {
	const words = typed.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '');
	const rank = (identity: Identity) => {
		if (!words) return 0;
		const at = identity.id.replace(/^@/, '');
		return at.startsWith(words.replace(/^@/, '')) ? 0 : identity.id.includes(words) ? 1 : identity.name?.toLowerCase().includes(words) ? 2 : -1;
	};
	return known
		.flatMap((identity) => {
			const fit = rank(identity);
			return fit < 0 ? [] : [{ identity, fit }];
		})
		.sort((a, b) => a.fit - b.fit || b.identity.count - a.identity.count || (b.identity.links ?? 0) - (a.identity.links ?? 0) || a.identity.id.localeCompare(b.identity.id))
		.slice(0, limit)
		.map(({ identity }) => identity);
}

/** Lists of accounts and sites as one, each once: an earlier list's entry stands, and takes a name from a later one if it has none. */
export function joinIdentities(...lists: Identity[][]): Identity[] {
	const found = new Map<string, Identity>();
	for (const identity of lists.flat()) {
		const known = found.get(identity.id);
		if (!known) found.set(identity.id, identity);
		else if ((!known.name && identity.name) || (known.links === undefined && identity.links !== undefined)) found.set(identity.id, { ...known, name: known.name ?? identity.name, links: known.links ?? identity.links });
	}
	return [...found.values()];
}

/** Where `?owner=demo` keeps its groups, in the browser. */
const DEMO_KEY = 'people-demo';

export const peopleDemoRequested = () => location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo';

export function readDemoPeople(): PeopleMap | null {
	try {
		const kept = localStorage.getItem(DEMO_KEY);
		return kept ? cleanPeopleMap(JSON.parse(kept)) : null;
	} catch {
		return null;
	}
}

export function writeDemoPeople(map: PeopleMap): void {
	try {
		localStorage.setItem(DEMO_KEY, JSON.stringify(map));
	} catch {
		/* Kept on the page only. */
	}
}
