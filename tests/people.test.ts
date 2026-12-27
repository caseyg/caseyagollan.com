import { describe, expect, test } from 'bun:test';
import { acceptSuggestion, cleanMember, cleanPeopleMap, dismissSuggestion, joinIdentities, memberStem, offerMembers, mergeMembers, publicPeople, removeMember, removePerson, siteOf, suggestionDiff, suggestMerges, type Identity, type PeopleMap } from '../src/lib/people';
import { identities, peopleStats } from '../src/lib/people-stats';
import { withoutPeople, type StatEntry, type StatsData } from '../src/lib/post-stats';
import { commitPeople, PEOPLE_PATH } from '../src/lib/server/people';
import { linkedSites, statsData } from '../src/lib/server/post-stats';
import { allFollows, syncFollows } from '../src/lib/server/people-follows';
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

describe('a suggestion as a diff', () => {
	const accounts = [who('@ada@a.example', 5, 'Ada Okafor'), who('@ada.bsky.social', 3), who('ada.org', 1)];

	test('for someone new, all of it is added', () => {
		const [suggestion] = suggestMerges(accounts, { people: [] });
		const diff = suggestionDiff({ people: [] }, suggestion, { out: ['ada.org'] });
		expect(diff).toEqual({ name: 'Ada Okafor', nameChange: 'added', members: [{ id: '@ada@a.example', change: 'added' }, { id: '@ada.bsky.social', change: 'added' }] });
	});

	test('for a person already there, it shows all of theirs and what is added, changed and removed, and accepting does just that', () => {
		// other.example shares nothing with the rest: the suggestion doesn't name it, the diff does.
		const map: PeopleMap = { people: [{ id: 'ada', name: 'Ada', members: ['other.example', '@ada@a.example'] }] };
		const [suggestion] = suggestMerges(accounts, map);
		expect(suggestionDiff(map, suggestion)).toEqual({ name: 'Ada', members: [{ id: 'other.example' }, { id: '@ada@a.example' }, { id: '@ada.bsky.social', change: 'added' }, { id: 'ada.org', change: 'added' }] });

		const edits = { name: 'Ada Okafor', out: ['other.example', 'ada.org'] };
		const diff = suggestionDiff(map, suggestion, edits);
		expect(diff).toEqual({ name: 'Ada Okafor', was: 'Ada', nameChange: 'changed', members: [{ id: 'other.example', change: 'removed' }, { id: '@ada@a.example' }, { id: '@ada.bsky.social', change: 'added' }] });
		const accepted = acceptSuggestion(map, suggestion, edits);
		expect(accepted.people).toEqual([{ id: 'ada', name: 'Ada Okafor', members: ['@ada@a.example', '@ada.bsky.social'] }]);
		// What was left out isn't offered straight back.
		expect(suggestMerges(accounts, accepted)).toEqual([]);
	});

	test('many accepted in turn leave nothing to suggest, and a cleared name keeps the one there', () => {
		const more = [...accounts, who('@lin@a.example', 2), who('lin.example', 1)];
		const map: PeopleMap = { people: [{ id: 'ada', name: 'Ada', members: ['@ada@a.example'] }] };
		const accepted = suggestMerges(more, map).reduce((all, suggestion) => acceptSuggestion(all, suggestion, suggestion.person ? { name: ' ' } : {}), map);
		expect(accepted.people.map(({ name, members }) => [name, members.length])).toEqual([['Ada', 3], ['@lin@a.example', 2]]);
		expect(suggestMerges(more, accepted)).toEqual([]);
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

describe('what the fields offer', () => {
	const known: Identity[] = [
		{ id: '@kissane@mstdn.social', label: '@kissane@mstdn.social', name: 'Erin Kissane', count: 20 },
		{ id: 'kissane.example', label: 'kissane.example', count: 0, links: 9 },
		{ id: 'wreckage.example', label: 'wreckage.example', count: 0, links: 30 },
		{ id: '@erin.example', label: '@erin.example', name: 'Erin Kissane', count: 0 },
		{ id: '@zed@a.example', label: '@zed@a.example', count: 0 }
	];

	test('what fits the words typed: answered accounts, then sites by links, then the rest', () => {
		expect(offerMembers(known, '').map(({ id }) => id)).toEqual(['@kissane@mstdn.social', 'wreckage.example', 'kissane.example', '@erin.example', '@zed@a.example']);
		expect(offerMembers(known, 'kiss').map(({ id }) => id)).toEqual(['@kissane@mstdn.social', 'kissane.example', '@erin.example']);
		expect(offerMembers(known, 'https://www.wreck').map(({ id }) => id)).toEqual(['wreckage.example']);
		expect(offerMembers(known, '', 2)).toHaveLength(2);
	});

	test('lists join with each account once, keeping its posts and taking a name', () => {
		const joined = joinIdentities([{ id: '@a@x.example', label: '@A@x.example', count: 3 }], [{ id: '@a@x.example', label: '@a@x.example', name: 'A', count: 0 }, { id: 'b.example', label: 'b.example', count: 0, links: 2 }]);
		expect(joined).toEqual([{ id: '@a@x.example', label: '@A@x.example', count: 3, name: 'A', links: undefined }, { id: 'b.example', label: 'b.example', count: 0, links: 2 }]);
	});

	test('accounts only followed join a suggestion but never make one alone', () => {
		const followed = [who('@mika@a.example', 0, 'Mika Tanaka'), who('@mika.example', 0, 'Mika Tanaka')];
		expect(suggestMerges(followed, { people: [] })).toEqual([]);
		expect(suggestMerges([...followed, who('@mika@b.example', 2)], { people: [] })[0].members).toEqual(['@mika@b.example', '@mika.example', '@mika@a.example']);
	});
});

test('linkedSites counts a post once per site it links to, and leaves out own sites and social posts', () => {
	const post = (more: Partial<Post>): Post => ({ slug: 's', type: 'note', date: '2026-12-01T10:00:00-05:00', content: '', filePath: 'content/notes/s.md', ...more });
	const sites = linkedSites([
		post({ content: 'See [this](https://www.example.com/a) and https://example.com/b. Also <a href="https://github.com/Ada/thing">that</a>.' }),
		post({ content: 'More at https://example.com/c, https://caseyagollan.com/x, https://files.caseyagollan.com/y.png and https://mastodon.social/@someone/123' }),
		post({ type: 'bookmark', bookmarkOf: 'https://paper.example.org/story', content: '' })
	]);
	expect(sites.map(({ id, links, count }) => [id, links, count])).toEqual([['example.com', 2, 0], ['github.com/ada', 1, 0], ['paper.example.org', 1, 0]]);
});

describe('follows', () => {
	const site = { name: 'C', url: 'https://c.example/', photo: '', note: '', locality: '', profiles: [{ label: 'Mastodon', href: 'https://social.example/@casey' }, { label: 'Bluesky', href: 'https://bsky.app/profile/c.example' }] };
	const bucket = () => {
		const kept = new Map<string, string>();
		return { kept, get: async (key: string) => (kept.has(key) ? { json: async () => JSON.parse(kept.get(key)!) } : null), put: async (key: string, value: string) => void kept.set(key, value) } as unknown as R2Bucket & { kept: Map<string, string> };
	};
	const network = (down: string[] = []) => {
		const asked: string[] = [];
		const fetcher = (async (input: RequestInfo | URL) => {
			const url = String(input);
			asked.push(url);
			if (down.some((host) => url.includes(host))) return new Response('no', { status: 500 });
			if (url.includes('/accounts/lookup')) return Response.json({ id: '7' });
			if (url.endsWith('/accounts/7/following?limit=80')) return Response.json([{ acct: 'Local', display_name: 'Local One', url: 'https://social.example/@Local' }, { acct: 'far@other.example', display_name: '' }], { headers: { link: '<https://social.example/api/v1/accounts/7/following?limit=80&max_id=5>; rel="next"' } });
			if (url.includes('/accounts/7/following?limit=80&max_id=5')) return Response.json([{ acct: 'last@other.example', display_name: 'Last' }], { headers: { link: '<https://evil.example/next>; rel="next"' } });
			if (url.includes('getFollows') && !url.includes('cursor')) return Response.json({ follows: [{ handle: 'ada.example', displayName: 'Ada' }, { handle: 'handle.invalid' }], cursor: 'c2' });
			if (url.includes('getFollows')) return Response.json({ follows: [{ handle: 'bo.bsky.social' }] });
			return new Response('?', { status: 404 });
		}) as typeof fetch;
		return { asked, fetcher };
	};

	test('reads every page of both networks into members, and only once a day', async () => {
		const state = bucket();
		const { asked, fetcher } = network();
		const first = await syncFollows({ PUBLISHING_STATE: state }, { fetcher, now: Date.parse('2026-12-06T00:00:00Z'), site });
		expect(first.failed).toEqual([]);
		expect(allFollows(first.file).map(({ id, label, name, href }) => [id, label, name, href])).toEqual([
			['@local@social.example', '@Local@social.example', 'Local One', 'https://social.example/@Local'],
			['@far@other.example', '@far@other.example', undefined, 'https://social.example/@far@other.example'],
			['@last@other.example', '@last@other.example', 'Last', 'https://social.example/@last@other.example'],
			['@ada.example', '@ada.example', 'Ada', 'https://bsky.app/profile/ada.example'],
			['@bo.bsky.social', '@bo.bsky.social', undefined, 'https://bsky.app/profile/bo.bsky.social']
		]);
		expect(asked.some((url) => url.includes('evil.example'))).toBe(false);
		const again = await syncFollows({ PUBLISHING_STATE: state }, { fetcher, now: Date.parse('2026-12-06T12:00:00Z'), site });
		expect(again.skipped).toBe('fresh');
		expect(allFollows(again.file)).toHaveLength(5);
		expect((await syncFollows({ PUBLISHING_STATE: state }, { fetcher, now: Date.parse('2026-12-07T00:00:01Z'), site })).skipped).toBeUndefined();
		expect((await syncFollows({}, { fetcher, site })).skipped).toBe('no-bucket');
	});

	test('a network that is down keeps its list, and is not asked again at once', async () => {
		const state = bucket();
		await syncFollows({ PUBLISHING_STATE: state }, { fetcher: network().fetcher, now: Date.parse('2026-12-06T00:00:00Z'), site });
		const later = Date.parse('2026-12-07T01:00:00Z');
		const down = await syncFollows({ PUBLISHING_STATE: state }, { fetcher: network(['social.example']).fetcher, now: later, site });
		expect(down.failed).toEqual(['mastodon']);
		expect(down.mastodon).toBe(3);
		expect(down.file!.fetchedAt).toBe('2026-12-06T00:00:00.000Z');
		expect((await syncFollows({ PUBLISHING_STATE: state }, { fetcher: network().fetcher, now: later + 60_000, site })).skipped).toBe('tried');
		expect((await syncFollows({ PUBLISHING_STATE: state }, { fetcher: network().fetcher, now: later + 16 * 60_000, site })).failed).toEqual([]);
	});
});

test('the stats everyone gets say nothing of whose posts they answer', async () => {
	const { withoutPeople } = await import('../src/lib/post-stats');
	const bare = withoutPeople({
		entries: [
			{ d: '2026-01-01', t: 'like', w: 0, s: 1, a: '@a.bsky.social' },
			{ d: '2026-01-02', t: 'bookmark', w: 0, o: 'example.com' },
			{ d: '2026-01-03', t: 'note', w: 12, h: '/2026/01/03/x/', l: 'X' }
		],
		tagNames: { a: 'A' },
		people: { '@a.bsky.social': 'https://bsky.app/profile/a.bsky.social' },
		names: { '@a.bsky.social': 'A' }
	});
	expect(JSON.stringify(bare)).not.toMatch(/bsky|example\.com/);
	expect(bare.entries).toHaveLength(3);
	expect(bare.entries[2].h).toBe('/2026/01/03/x/');
	expect(bare.tagNames).toEqual({ a: 'A' });
});

test('rows of people carry what they stand for, so a renamed one is still found', () => {
	const data: StatsData = {
		entries: [
			{ d: '2026-01-01', t: 'like', w: 0, s: 1, a: '@a.bsky.social' },
			{ d: '2026-01-02', t: 'like', w: 0, s: 1, a: '@a@mastodon.social' },
			{ d: '2026-01-03', t: 'like', w: 0, s: 1, a: '@b.bsky.social' }
		],
		tagNames: {},
		people: {}
	};
	const map = mergeMembers({ people: [] }, ['@a.bsky.social', '@a@mastodon.social'], 'A');
	const rows = peopleStats(data, map, new Date('2026-02-01')).people;
	expect(rows.map((row) => row.id)).toEqual([`person:${map.people[0].id}`, '@b.bsky.social']);
});

test('on the people page a bar and a mark name whose post was answered and how it begins', async () => {
	const { peopleStats } = await import('../src/lib/people-stats');
	const { EMPTY_PEOPLE } = await import('../src/lib/people');
	const stats = peopleStats(
		{
			tagNames: {},
			people: { '@ada@example.social': 'https://example.social/@ada' },
			entries: [
				{ d: '2026-11-03', t: 'like', w: 0, s: 1, a: '@ada@example.social', l: 'Grilled lettuce' },
				{ d: '2026-11-09', t: 'repost', w: 0, s: 1, a: '@ada@example.social' }
			]
		},
		EMPTY_PEOPLE,
		new Date(2026, 11, 5)
	);
	expect(stats.months[0]).toMatchObject({ label: 'November 2026', href: '/2026/11/', tips: [{ items: [{ icon: '🔁', text: '@ada@example.social' }, { icon: '♥', text: '@ada@example.social: Grilled lettuce' }], more: 0 }, { items: [], more: 0 }] });
	expect(stats.people[0].marks![0]).toMatchObject({ href: '/2026/11/' });
	expect(stats.people[0].marks![1]).toBeUndefined();
});

describe('a person\'s own sites, from their profile', () => {
	test('links, addresses and bare domains are read; handles and mentions are not', async () => {
		const { profileSites } = await import('../src/lib/people-profile-links');
		expect(profileSites('Writing and thinking at wrecka.ge, co-running @unbreaking.org. See https://Example.com/about and me@mail.example.')).toEqual(['wrecka.ge', 'example.com']);
		expect(profileSites('<a href="https://erinkissane.com" rel="me"><span class="invisible">https://</span><span>erinkissane.com</span></a>')).toEqual(['erinkissane.com']);
		expect(profileSites('<p>with <a href="https://mas.to/@someone" class="u-url mention">@<span>someone</span></a> on github.com/Ada</p>')).toEqual(['github.com/ada']);
		expect(profileSites('<a href="https://mas.to/@kissane" rel="me">mas.to/@kissane</a> https://bsky.app/profile/Ada.example https://www.youtube.com/@ada')).toEqual(['@kissane@mas.to', '@ada.example', 'youtube.com/@ada']);
		expect(profileSites('photo.jpg and v1.2 and e.g. nothing', undefined)).toEqual([]);
	});

	const accounts: Identity[] = [
		{ id: '@kissane.myatproto.social', label: '@kissane.myatproto.social', name: 'Erin Kissane', count: 40, sites: ['wrecka.ge', 'atmosphere.coop', '@erin@other.example'] },
		{ id: '@kissane@mstdn.social', label: '@kissane@mstdn.social', name: 'Erin Kissane', count: 20, sites: ['erinkissane.com', 'incisive.nu'], own: ['erinkissane.com'] },
		{ id: 'wrecka.ge', label: 'wrecka.ge', count: 0, links: 4 },
		{ id: 'incisive.nu', label: 'incisive.nu', count: 0, links: 2 },
		{ id: '@erin@other.example', label: '@erin@other.example', name: 'E', count: 1 }
	];

	test('a site the posts link to joins the account whose profile names it', () => {
		const [suggestion] = suggestMerges(accounts, { people: [] });
		// Linked sites and one the network checked; a site only named, and unknown to the posts, is left out.
		expect(suggestion.members.sort()).toEqual(['@erin@other.example', '@kissane.myatproto.social', '@kissane@mstdn.social', 'erinkissane.com', 'incisive.nu', 'wrecka.ge']);
		expect(suggestion.reasons).toContain('profile');
	});

	test('it is offered to a person already made', () => {
		const map = mergeMembers({ people: [] }, ['@kissane.myatproto.social', '@kissane@mstdn.social'], 'Erin Kissane');
		const [suggestion] = suggestMerges(accounts, map);
		expect(suggestion.person).toBe(map.people[0].id);
		expect(suggestion.members).toContain('wrecka.ge');
	});

	test('a site many profiles name is nobody\'s', () => {
		const many: Identity[] = ['a', 'b', 'c', 'd'].map((name) => ({ id: `@${name}x1.bsky.social`, label: name, count: 3, sites: ['patreon.example'] }));
		expect(suggestMerges([...many, { id: 'patreon.example', label: 'patreon.example', count: 0, links: 9 }], { people: [] })).toEqual([]);
	});

	test('profiles are read in batches and kept, unread ones first', async () => {
		const { syncProfiles } = await import('../src/lib/server/people-profiles');
		const kept = new Map<string, string>();
		const bucket = { get: async (key: string) => (kept.has(key) ? { json: async () => JSON.parse(kept.get(key)!) } : null), put: async (key: string, body: string) => void kept.set(key, body) } as unknown as R2Bucket;
		const asked: string[] = [];
		const fetcher = (async (input: RequestInfo | URL) => {
			const address = String(input);
			asked.push(address);
			if (address.includes('getProfiles')) return Response.json({ profiles: [{ handle: 'a.bsky.social', description: 'I write at a.example' }] });
			if (address.includes('mstdn.social')) return Response.json({ note: '<p>hello</p>', fields: [{ value: '<a href="https://b.example">b.example</a>', verified_at: '2026-01-01' }] });
			return new Response('no', { status: 500 });
		}) as typeof fetch;
		const first = await syncProfiles({ PUBLISHING_STATE: bucket }, ['@a.bsky.social', '@b@mstdn.social', '@c@down.example', 'site.example'], { fetcher, now: 1_800_000_000_000 });
		expect(first.remaining).toBe(0);
		expect(first.file.profiles['@a.bsky.social'].sites).toEqual(['a.example']);
		expect(first.file.profiles['@b@mstdn.social']).toMatchObject({ sites: ['b.example'], own: ['b.example'] });
		expect(first.file.profiles['@c@down.example'].sites).toEqual([]);
		const calls = asked.length;
		await syncProfiles({ PUBLISHING_STATE: bucket }, ['@a.bsky.social', '@b@mstdn.social', '@c@down.example'], { fetcher, now: 1_800_000_100_000 });
		expect(asked.length).toBe(calls);
	});
});

describe('posts that link a person\'s site', () => {
	const data: StatsData = {
		entries: [
			{ d: '2026-05-01', t: 'like', w: 0, s: 1, a: '@erin.example', k: ['wrecka.example'] },
			{ d: '2026-05-02', t: 'like', w: 0, s: 1, a: '@ethan.example', k: ['wrecka.example', 'news.example'] },
			{ d: '2026-05-03', t: 'note', w: 40, h: '/2026/05/03/a/', l: 'On knowledge', k: ['wrecka.example'] },
			{ d: '2026-05-04', t: 'note', w: 10, h: '/2026/05/04/b/', k: ['news.example'] }
		],
		tagNames: {},
		people: { '@erin.example': 'https://bsky.app/profile/erin.example', '@ethan.example': 'https://bsky.app/profile/ethan.example' }
	};
	const map = mergeMembers({ people: [] }, ['@erin.example', 'wrecka.example'], 'Erin');
	const stats = peopleStats(data, map, new Date(2026, 4, 20));

	test('count for that person, once each, and the site is listed in their row', () => {
		const erin = stats.people.find((row) => row.label === 'Erin')!;
		expect(erin.count).toBe(3);
		expect(erin.parts?.map((part) => [part.label, part.count])).toEqual([['wrecka.example', 3], ['@erin.example', 1]]);
		expect(stats.people.find((row) => row.label === '@ethan.example')?.count).toBe(1);
		// A site that is nobody's is not a person.
		expect(stats.people.some((row) => row.label === 'news.example')).toBe(false);
	});

	test('a post is counted once in the figures about posts', () => {
		const all = (label: string) => stats.rows.find((row) => row.label === label)!.values[2];
		expect(all('Posts answering or linking them')).toBe('3');
		expect(all('Likes')).toBe('2');
		expect(all('Other posts linking them')).toBe('1');
		expect(stats.months.reduce((sum, month) => sum + month.values[0] + month.values[1], 0)).toBe(3);
		// A like of someone else's post that links the site is not a like of the person's.
		expect(stats.liked.find((bar) => bar.label === 'Erin')?.value).toBe(1);
	});

	test('the page everyone gets carries no links', () => {
		expect(withoutPeople(data).entries.every((entry) => !('k' in entry))).toBe(true);
	});
});
