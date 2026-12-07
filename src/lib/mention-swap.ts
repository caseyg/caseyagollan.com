/**
 * The same person is mentioned by a different handle on each network. When one text becomes a
 * copy per network, each copy's mentions turn into that network's handles, for the people known
 * on both: those grouped on the people page, and followed accounts that share a name.
 */
import type { FollowedAccount, SocialService } from './social-text';

/** One person's handle on each network, without the leading @: `name.bsky.social`, `name@server`. */
export interface MentionPair { bluesky: string; mastodon: string }

const serviceOf = (handle: string): SocialService => handle.includes('@') ? 'mastodon' : 'bluesky';

/**
 * Pairs from people (each a list of members: `@name@server`, `@name.bsky.social`, sites) and from
 * followed accounts. Only a person with exactly one handle on each network is paired, and a
 * grouped person wins over a shared name.
 */
export function mentionPairs(people: { members: string[] }[], follows: FollowedAccount[] = []): MentionPair[] {
	const pairs: MentionPair[] = [];
	const taken = new Set<string>();
	const add = (bluesky: string[], mastodon: string[]) => {
		if (bluesky.length !== 1 || mastodon.length !== 1) return;
		const pair = { bluesky: bluesky[0].toLowerCase(), mastodon: mastodon[0].toLowerCase() };
		if (taken.has(pair.bluesky) || taken.has(pair.mastodon)) return;
		taken.add(pair.bluesky); taken.add(pair.mastodon);
		pairs.push(pair);
	};
	for (const person of people) {
		const handles = person.members.filter(member => member.startsWith('@')).map(member => member.slice(1));
		add(handles.filter(handle => serviceOf(handle) === 'bluesky'), handles.filter(handle => serviceOf(handle) === 'mastodon'));
	}
	const named = new Map<string, FollowedAccount[]>();
	for (const account of follows) {
		const name = account.name.trim().toLowerCase();
		if (name) named.set(name, [...(named.get(name) ?? []), account]);
	}
	for (const accounts of named.values()) add(accounts.filter(account => account.service === 'bluesky').map(account => account.handle), accounts.filter(account => account.service === 'mastodon').map(account => account.handle));
	return pairs;
}

// A mention: @name.tld on Bluesky, @name@server on Mastodon. The same start as `mentionQuery` reads.
const MENTION = /(^|[\s(—])@([\w.-]+(?:@[\w.-]+)?)/g;

/**
 * A handle chosen by hand for a mention, per network, keyed by the mention as written (lowercase,
 * without the @). It wins over the pairs.
 */
export type MentionChoices = Record<string, Partial<MentionPair>>;

/** A mention without the full stop or comma that ends the words around it. */
const bare = (handle: string) => handle.slice(0, handle.length - (/[.-]+$/.exec(handle)?.[0].length ?? 0));

/** The mentions in a text, each once, lowercase and without the @, in the order they come. */
export function mentionsIn(text: string): string[] {
	return [...new Set(Array.from(text.matchAll(MENTION), match => bare(match[2]).toLowerCase()))].filter(Boolean);
}

/**
 * The handle a mention goes out as on `to`: chosen by hand, else the paired person's handle there,
 * else nothing, and the mention stays as written.
 */
export function handleFor(handle: string, to: SocialService, pairs: MentionPair[], choices: MentionChoices = {}): string | undefined {
	const key = handle.toLowerCase();
	const chosen = choices[key]?.[to]?.trim().replace(/^@/, '');
	if (chosen) return chosen;
	return pairs.find(pair => pair.bluesky === key || pair.mastodon === key)?.[to];
}

/** Text with each mention written as its handle on `to`: chosen by hand, else a paired person's. Other mentions stay. */
export function swapMentions(text: string, to: SocialService, pairs: MentionPair[], choices: MentionChoices = {}): string {
	if ((!pairs.length && !Object.keys(choices).length) || !text.includes('@')) return text;
	return text.replace(MENTION, (whole, before: string, handle: string) => {
		// Words end a mention with a full stop or comma that isn't part of the handle.
		const name = bare(handle), tail = handle.slice(name.length);
		const other = handleFor(name, to, pairs, choices);
		// A handle already right for `to` stays as it was typed.
		return other && other.toLowerCase() !== name.toLowerCase() ? `${before}@${other}${tail}` : whole;
	});
}
