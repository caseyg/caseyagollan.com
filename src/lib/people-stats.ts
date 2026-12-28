// The numbers about people: whose posts Casey likes, reposts, answers and bookmarks, with every
// account and site the owner grouped counted as one person. Pure and client-safe, worked out in the
// browser from the stats page's entries like the rest of its figures.

import { isHandle, personIndex, type Identity, type PeopleMap } from './people';
import { bucketTips, monthPlace, tallyMonths, type ActivityRow, type ChartBucket, type StatEntry, type StatRow, type StatsData, type StripMark } from './post-stats';

export interface PersonBar {
	label: string;
	href?: string;
	value: number;
}

export interface PeopleStats {
	columns: string[];
	rows: StatRow[];
	/** Posts answering or linking people a month: likes and reposts, then replies, bookmarks and other posts that link a person's site. */
	months: ChartBucket[];
	series: string[];
	/** Different people answered each month. */
	peopleMonths: ChartBucket[];
	/** Everyone, most answered first; a person of several accounts carries them as `parts`. */
	people: ActivityRow[];
	/** Where they are: Bluesky, each Mastodon server, the web. */
	places: ActivityRow[];
	liked: PersonBar[];
	reposted: PersonBar[];
	replied: PersonBar[];
}

const DAY = 86_400_000;
const dayNumber = (day: string) => Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / DAY);
const monthIndex = (day: string) => +day.slice(0, 4) * 12 + (+day.slice(5, 7) - 1);
const number = (n: number) => Math.round(n).toLocaleString('en-US');

const WINDOWS: { label: string; days: number }[] = [
	{ label: '30 days', days: 30 },
	{ label: '1 year', days: 365 },
	{ label: 'All time', days: Infinity }
];
const SERIES = ['Likes and reposts', 'Replies, bookmarks and links'];

/** The account or site an entry answers, as a member. */
export const entryMember = (entry: StatEntry) => (entry.a ?? entry.o)?.toLowerCase();

/** Every account and site the posts answer, for the editor: most posts first. */
export function identities(data: StatsData): Identity[] {
	const found = new Map<string, Identity>();
	for (const entry of data.entries) {
		const id = entryMember(entry);
		if (!id) continue;
		const known = found.get(id);
		if (known) known.count++;
		else if (entry.a) found.set(id, { id, label: entry.a, name: data.names?.[entry.a], href: data.people[entry.a], count: 1 });
		else found.set(id, { id, label: entry.o!, href: `https://${entry.o}`, count: 1 });
	}
	return [...found.values()].sort((a, b) => b.count - a.count || a.id.localeCompare(b.id));
}

/** Where an account is: "Bluesky", its Mastodon server, or "Web" for a site. */
function placeOf(member: string): string {
	if (!isHandle(member)) return 'Web';
	return member.slice(1).split('@')[1] ?? 'Bluesky';
}

export function peopleStats(data: StatsData, map: PeopleMap, now: Date = new Date()): PeopleStats {
	const today = Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY);
	const index = personIndex(map);
	const labels = new Map(identities(data).map((identity) => [identity.id, identity]));
	// A site counts only once it is someone's: a bookmarked newspaper is not a person. A post counts
	// for whose post it answers and for everyone whose site it links to, once each: `tied` holds it
	// once for each of a person's accounts and sites it touches, `entries` once for each person, and
	// `post` marks the first of those, so a figure about posts counts it once.
	const tied = data.entries
		.flatMap((entry) => {
			const age = Math.max(0, today - dayNumber(entry.d));
			const answered = entryMember(entry);
			const members = [...new Set([...(answered ? [answered] : []), ...(entry.k ?? [])])].filter((member) => index.has(member) || (member === answered && !!entry.a));
			const seen = new Set<string>();
			return members.map((member, at) => {
				const person = index.get(member);
				const who = person ? `person:${person.id}` : member;
				const again = seen.has(who);
				seen.add(who);
				return { ...entry, member, who, age, again, post: at === 0, answers: member === answered };
			});
		})
		.sort((a, b) => b.age - a.age);
	const entries = tied.filter((entry) => !entry.again);
	const empty: PeopleStats = { columns: WINDOWS.map(({ label }) => label), rows: [], months: [], series: SERIES, peopleMonths: [], people: [], places: [], liked: [], reposted: [], replied: [] };
	if (!entries.length) return empty;
	type Entry = (typeof entries)[number];

	const first = monthIndex(entries[0].d);
	const last = Math.max(now.getFullYear() * 12 + now.getMonth(), monthIndex(entries[entries.length - 1].d));
	const span = last - first + 1;
	const bucketOf = (entry: StatEntry) => monthIndex(entry.d) - first;
	const nameOf = (who: string) => (who.startsWith('person:') ? (map.people.find(({ id }) => `person:${id}` === who)?.name ?? who) : (labels.get(who)?.label ?? who));
	// A post in a tooltip: whose it answers, then how theirs (or Casey's reply) begins.
	const say = (entry: StatEntry) => [nameOf((entry as Entry).who), entry.l].filter(Boolean).join(': ');
	const bucket = (at: number, values: number[], behind: Entry[][]): ChartBucket => {
		const { label, href } = monthPlace(first + at);
		return { label, values, ...((first + at) % 12 === 0 || at === 0 ? { tick: label.slice(-4) } : {}), ...(behind.some((list) => list.length) ? { href, tips: bucketTips(behind, say) } : {}) };
	};

	type Tallied = { count: number; ago: number; months: number[]; marks: (StripMark | undefined)[] };
	const tally = <K extends string>(keys: (entry: Entry) => K, list: Entry[] = entries) => tallyMonths(list, (entry) => [keys(entry)], first, span, say);
	const order = (a: ActivityRow, b: ActivityRow) => b.count - a.count || a.ago - b.ago || a.label.localeCompare(b.label);
	const memberRow = (member: string, row: Tallied): ActivityRow => ({ id: member, label: labels.get(member)?.label ?? member, href: labels.get(member)?.href ?? (isHandle(member) ? undefined : `https://${member}`), ...row });

	const byMember = tally((entry) => entry.member, tied);
	const people = [...tally((entry) => entry.who)]
		.map(([who, row]): ActivityRow => {
			if (!who.startsWith('person:')) return { ...memberRow(who, row), id: who };
			const person = map.people.find(({ id }) => `person:${id}` === who)!;
			const parts = person.members.flatMap((member) => (byMember.has(member) ? [memberRow(member, byMember.get(member)!)] : [])).sort(order);
			return { label: person.name, id: who, ...row, parts };
		})
		.sort(order);

	const places = [...tally((entry) => placeOf(entry.member))].map(([place, row]): ActivityRow => ({ label: place, href: place.includes('.') ? `https://${place}` : undefined, ...row })).sort(order);

	const firstSeen = new Map<string, number>();
	for (const entry of entries) if (!firstSeen.has(entry.who)) firstSeen.set(entry.who, entry.age);
	const column = (measure: (within: Entry[], days: number) => string) => WINDOWS.map(({ days }) => measure(entries.filter((entry) => entry.age < days), days));
	const ANSWERS = ['like', 'repost', 'reply', 'bookmark'];
	const count = (list: Entry[], is: (entry: Entry) => boolean) => number(list.filter((entry) => entry.post && is(entry)).length);
	const kind = (label: string, type: string): StatRow => ({ label, indent: true, values: column((list) => count(list, (entry) => entry.t === type)) });
	const rows: StatRow[] = [
		{ label: 'People', values: column((list) => number(new Set(list.map((entry) => entry.who)).size)) },
		{ label: 'New', indent: true, values: column((_list, days) => number([...firstSeen.values()].filter((age) => age < days).length)) },
		{ label: 'Of several accounts', indent: true, values: column((list) => number(new Set(list.filter((entry) => entry.who.startsWith('person:')).map((entry) => entry.who)).size)) },
		{ label: 'Posts answering or linking them', gap: true, values: column((list) => count(list, () => true)) },
		kind('Likes', 'like'),
		kind('Reposts', 'repost'),
		kind('Replies', 'reply'),
		kind('Bookmarks', 'bookmark'),
		{ label: 'Other posts linking them', indent: true, values: column((list) => count(list, (entry) => !ANSWERS.includes(entry.t))) }
	];

	const kindAt = (entry: Entry) => (entry.t === 'like' || entry.t === 'repost' ? 0 : 1);
	const kindCounts = Array.from({ length: span }, () => [0, 0]);
	const seen = Array.from({ length: span }, () => new Set<string>());
	const inMonth = Array.from({ length: span }, () => [] as Entry[]);
	for (const entry of entries) {
		const at = bucketOf(entry);
		seen[at].add(entry.who);
		if (!entry.post) continue;
		inMonth[at].push(entry);
		kindCounts[at][kindAt(entry)]++;
	}

	const top = (type: string): PersonBar[] =>
		[...tally((entry) => entry.who, entries.filter((entry) => entry.t === type && entry.answers))]
			.map(([who, { count }]) => ({ label: nameOf(who), href: who.startsWith('person:') ? undefined : labels.get(who)?.href, value: count }))
			.sort((a, b) => b.value - a.value || a.label.localeCompare(b.label));

	return {
		columns: empty.columns,
		rows,
		months: kindCounts.map((values, at) => bucket(at, values, [0, 1].map((kind) => inMonth[at].filter((entry) => kindAt(entry) === kind)))),
		series: SERIES,
		peopleMonths: seen.map((set, at) => bucket(at, [set.size], [inMonth[at]])),
		people,
		places,
		liked: top('like'),
		reposted: top('repost'),
		replied: top('reply')
	};
}
