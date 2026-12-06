import { describe, expect, test } from 'bun:test';
import { cleanMember, cleanPeopleMap, dismissSuggestion, memberStem, mergeMembers, publicPeople, removeMember, removePerson, siteOf, suggestMerges, type Identity, type PeopleMap } from '../src/lib/people';
import { identities, peopleStats } from '../src/lib/people-stats';
import type { StatEntry, StatsData } from '../src/lib/post-stats';
import { commitPeople, PEOPLE_PATH } from '../src/lib/server/people';
import { statsData } from '../src/lib/server/post-stats';
import type { Post } from '../src/lib/posts-types';

const who = (id: string, count = 1, name?: string): Identity => ({ id, label: id, count, name });

describe('members', () => {
	test('a site is its host, or host and first folder where many people share one', () => {
		expect(siteOf('https://www.Example.com/writing/a-post')).toBe('example.com');
		expect(siteOf('https://github.com/Ada/thing')).toBe('github.com/ada');
		expect(siteOf('mailto:a@example.com')).toBeUndefined();
	});

	test('what the owner types is a handle, a domain or an address, or nothing', () => {
		expect(cleanMember(' @Kissane@Mstdn.social ')).toBe('@kissane@mstdn.social');
		expect(cleanMember('@kissane.bsky.social')).toBe('@kissane.bsky.social');
		expect(cleanMember('https://erinkissane.com/about')).toBe('erinkissane.com');
		expect(cleanMember('erinkissane.com')).toBe('erinkissane.com');
		expect(cleanMember('two words')).toBeNull();
		expect(cleanMember('nodots')).toBeNull();
	});

	test('the short name is the same across networks and sites', () => {
		expect(['@kissane@mstdn.social', '@kissane.myatproto.social', 'kissane.net', 'github.com/kissane', 'kissane.substack.com', 'www2.kissane.co.uk'].map(memberStem)).toEqual(Array(6).fill('kissane'));
	});
});

describe('suggestMerges', () => {
	const none: PeopleMap = { people: [] };

	test('the same handle on several sites is one suggestion, named as its busiest account is', () => {
		const [first, ...rest] = suggestMerges([who('@kissane.myatproto.social', 40, 'Erin Kissane'), who('@kissane@mstdn.social', 20), who('@kissane@mas.to', 2), who('@other@mas.to', 9)], none);
		expect(rest).toEqual([]);
		expect(first.members).toEqual(['@kissane.myatproto.social', '@kissane@mstdn.social', '@kissane@mas.to']);
		expect(first.name).toBe('Erin Kissane');
		expect(first.reasons).toEqual(['handle']);
	});

	test('a Bluesky handle that is a domain joins that domain, and a shared full name joins accounts', () => {
		const suggestions = suggestMerges([who('@aworkinglibrary@mstdn.social', 7, 'Mandy Brown'), who('aworkinglibrary.com', 2), who('@mb.example', 3, 'Mandy Brown'), who('@sam@a.example', 1, 'Sam'), who('@sammy@b.example', 1, 'Sam')], none);
		expect(suggestions).toHaveLength(1);
		expect(suggestions[0].members.toSorted()).toEqual(['@aworkinglibrary@mstdn.social', '@mb.example', 'aworkinglibrary.com']);
		expect(suggestions[0].reasons.toSorted()).toEqual(['handle', 'name']);
	});

	test('offers to add to a person, says nothing of one already whole, and stays down once turned down', () => {
		const accounts = [who('@ada@a.example', 5), who('@ada.bsky.social', 3), who('ada.org', 1)];
		const partly = mergeMembers(none, ['@ada@a.example', '@ada.bsky.social'], 'Ada');
		const [more] = suggestMerges(accounts, partly);
		expect(more.person).toBe('ada');
		expect(more.name).toBe('Ada');
		const whole = mergeMembers(partly, more.members, more.name, more.person);
		expect(whole.people).toEqual([{ id: 'ada', name: 'Ada', members: ['@ada@a.example', '@ada.bsky.social', 'ada.org'] }]);
		expect(suggestMerges(accounts, whole)).toEqual([]);
		expect(suggestMerges(accounts, dismissSuggestion(none, suggestMerges(accounts, none)[0].key))).toEqual([]);
	});
});

describe('the map', () => {
	test('a member belongs to one person, and a person with none left is gone', () => {
		let map = mergeMembers({ people: [] }, ['@a@x.example', '@b@x.example'], 'A');
		map = mergeMembers(map, ['@b@x.example', 'b.example'], 'B');
		expect(map.people.map(({ id, members }) => [id, members])).toEqual([['a', ['@a@x.example']], ['b', ['@b@x.example', 'b.example']]]);
		expect(removeMember(map, '@a@x.example').people.map(({ id }) => id)).toEqual(['b']);
		expect(removePerson(map, 'b').people.map(({ id }) => id)).toEqual(['a']);
	});

	test('what is saved is cleaned: no member twice, no empty people, ids unique', () => {
		const map = cleanPeopleMap({ people: [{ id: 'x', name: ' Ada ', members: ['@Ada@a.example', 'nonsense here'] }, { id: 'x', name: '', members: ['@ada@a.example', 'ada.example'] }, { name: 'Nobody', members: [] }], dismissed: ['k', 'k', 3] });
		expect(map).toEqual({ people: [{ id: 'x', name: 'Ada', members: ['@ada@a.example'] }, { id: 'ada-example', name: 'ada.example', members: ['ada.example'] }], dismissed: ['k'] });
		expect(publicPeople(map)).toEqual({ people: map.people });
		expect(cleanPeopleMap('junk')).toEqual({ people: [] });
	});
});

describe('peopleStats', () => {
	const NOW = new Date(2026, 11, 5);
	const entry = (d: string, t: string, more: Partial<StatEntry>): StatEntry => ({ d, t, w: 0, ...more });
	const data: StatsData = {
		entries: [
			entry('2026-12-01', 'like', { a: '@Ada@a.example' }),
			entry('2026-11-01', 'repost', { a: '@ada.bsky.social' }),
			entry('2025-01-10', 'bookmark', { o: 'ada.example.org' }),
			entry('2026-12-02', 'reply', { a: '@lin@b.example' }),
			entry('2026-12-03', 'bookmark', { o: 'news.example.com' }),
			entry('2026-12-04', 'note', {})
		],
		tagNames: {},
		people: { '@Ada@a.example': 'https://a.example/@Ada', '@ada.bsky.social': 'https://bsky.app/profile/ada.bsky.social', '@lin@b.example': 'https://b.example/@lin' },
		names: { '@Ada@a.example': 'Ada Okafor' }
	};
	const map: PeopleMap = { people: [{ id: 'ada', name: 'Ada Okafor', members: ['@ada@a.example', '@ada.bsky.social', 'ada.example.org'] }] };

	test('lists every account and site the posts answer, as members', () => {
		expect(identities(data).map(({ id, label, name, count }) => [id, label, name, count])).toContainEqual(['@ada@a.example', '@Ada@a.example', 'Ada Okafor', 1]);
		expect(identities(data).map(({ id }) => id)).toContain('news.example.com');
	});

	test('a group is one person whose parts are its accounts; a site nobody owns is not a person', () => {
		const stats = peopleStats(data, map, NOW);
		expect(stats.people.map(({ label, count }) => [label, count])).toEqual([['Ada Okafor', 3], ['@lin@b.example', 1]]);
		expect(stats.people[0].href).toBeUndefined();
		expect(stats.people[0].ago).toBe(4);
		expect(stats.people[0].parts!.map(({ label, count, href }) => [label, count, href])).toEqual([
			['@Ada@a.example', 1, 'https://a.example/@Ada'],
			['@ada.bsky.social', 1, 'https://bsky.app/profile/ada.bsky.social'],
			['ada.example.org', 1, 'https://ada.example.org']
		]);
		expect(stats.rows.find(({ label }) => label === 'People')!.values).toEqual(['2', '2', '2']);
		expect(stats.rows.find(({ label }) => label === 'New')!.values).toEqual(['1', '1', '2']);
		expect(stats.liked).toEqual([{ label: 'Ada Okafor', href: undefined, value: 1 }]);
		expect(stats.places.map(({ label }) => label).toSorted()).toEqual(['Bluesky', 'Web', 'a.example', 'b.example']);
	});

	test('ungrouped, every account stands alone and sites are left out', () => {
		const stats = peopleStats(data, { people: [] }, NOW);
		expect(stats.people.map(({ label }) => label).toSorted()).toEqual(['@Ada@a.example', '@ada.bsky.social', '@lin@b.example']);
		expect(stats.people.every((row) => !row.parts)).toBe(true);
	});
});

test('statsData notes the site a bookmark or like answers when no account is known', () => {
	const post = (more: Partial<Post>): Post => ({ slug: 's', type: 'note', date: '2026-12-01T10:00:00-05:00', content: '', filePath: 'content/notes/s.md', ...more });
	const { entries } = statsData([
		post({ type: 'bookmark', bookmarkOf: 'https://aworkinglibrary.com/writing/against-disliteracy' }),
		post({ type: 'like', properties: { 'like-of': ['https://github.com/ada/thing'] } }),
		post({ type: 'like', properties: { 'like-of': ['https://mastodon.social/@someone/123456'] } }),
		post({ type: 'bookmark', bookmarkOf: 'https://caseyagollan.com/2026/01/01/x/' }),
		post({ type: 'note' })
	]);
	expect(entries.map(({ o }) => o)).toEqual(['aworkinglibrary.com', 'github.com/ada', undefined, undefined, undefined]);
});

test('committing writes only the groups, and nothing when the repository has them', async () => {
	const files = new Map<string, string>();
	const writes: string[] = [];
	const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		if (!url.includes(`/contents/${PEOPLE_PATH}`)) return new Response('{}', { status: 404 });
		if (init?.method === 'PUT') {
			const body = JSON.parse(String(init.body)) as { content: string };
			files.set(PEOPLE_PATH, atob(body.content));
			writes.push(files.get(PEOPLE_PATH)!);
			return Response.json({ content: { sha: 'b' }, commit: { sha: 'c' } });
		}
		const kept = files.get(PEOPLE_PATH);
		return kept === undefined ? new Response('{}', { status: 404 }) : Response.json({ type: 'file', path: PEOPLE_PATH, sha: 'a', encoding: 'base64', content: btoa(kept) });
	}) as typeof fetch;
	const config = { owner: 'o', repo: 'r', branch: 'main', token: 't' } as unknown as Parameters<typeof commitPeople>[0];
	const map: PeopleMap = { people: [{ id: 'ada', name: 'Ada', members: ['@ada@a.example'] }], dismissed: ['secret'] };
	expect(await commitPeople(config, map, fetcher)).toBe('committed');
	expect(writes[0]).not.toContain('secret');
	expect(JSON.parse(writes[0])).toEqual({ people: map.people });
	expect(await commitPeople(config, map, fetcher)).toBe('unchanged');
});
