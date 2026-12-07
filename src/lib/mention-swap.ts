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

/** Text with each mention of a paired person written as their handle on `to`. Other mentions stay. */
export function swapMentions(text: string, to: SocialService, pairs: MentionPair[]): string {
	if (!pairs.length || !text.includes('@')) return text;
	const from = to === 'bluesky' ? 'mastodon' : 'bluesky';
	const known = new Map(pairs.map(pair => [pair[from], pair[to]]));
	return text.replace(MENTION, (whole, before: string, handle: string) => {
		// Words end a mention with a full stop or comma that isn't part of the handle.
		const tail = /[.-]+$/.exec(handle)?.[0] ?? '';
		const other = known.get(handle.slice(0, handle.length - tail.length).toLowerCase());
		return other ? `${before}@${other}${tail}` : whole;
	});
}
