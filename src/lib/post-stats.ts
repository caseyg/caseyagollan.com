// The numbers behind /posts/data/. Pure and client-safe: the page is prerendered with one compact
// entry per post, and everything shown is worked out from those and today's date, so "30 days" and
// "ago" stay true between builds.

import { POST_TYPE_EMOJI, POST_TYPE_PLURALS } from './posts-types';

export type StatNetwork = 'mastodon' | 'bluesky';

/** One public post, as little of it as the numbers need. */
export interface StatEntry {
	/** The post's own local day, YYYY-MM-DD. */
	d: string;
	/** Post type. */
	t: string;
	/** Words in the post's own text. */
	w: number;
	/** Someone else's post brought back to the site: a like, or a repost with nothing added. */
	s?: 1;
	/** Casey's own post that quotes another: a note with `quotation-of`, or a repost with words added. */
	q?: 1;
	/** Carries a picture or a video. */
	p?: 1;
	/** When in the day Casey posted it: minutes after midnight, by the clock where it was posted. */
	u?: number;
	/** Of its words (`w`), how many an AI wrote: all of a post stated as entirely an AI's, else its runs marked `<ai>`. */
	r?: number;
	/** Where Casey first posted it, when not on this site: `t` Twitter, `m` Mastodon, `b` Bluesky. */
	f?: 't' | 'm' | 'b';
	/** Pictures it carries, and how many of them are described in alt text. */
	i?: number;
	x?: number;
	/** Networks the post went to, or came from. */
	n?: StatNetwork[];
	/** Tags, lower case. */
	g?: string[];
	/** Whose post a like, repost or reply answers: a handle. */
	a?: string;
	/** Whose site a like, repost, reply or bookmark answers, when no account is known: `example.com`, `github.com/name`. */
	o?: string;
	/** Sites the post links to: in its words, or in the post it likes, reposts or quotes. The site in `o` is not repeated. */
	k?: string[];
	/** Address, for posts Casey wrote. */
	h?: string;
	/** A few words naming it: its title or how it begins. For a like or plain repost, how the other person's post begins. */
	l?: string;
}

export interface StatsData {
	entries: StatEntry[];
	/** Tags as written, by their lower-case key. */
	tagNames: Record<string, string>;
	/** Profile addresses by handle. */
	people: Record<string, string>;
	/** The names people go by, by handle. */
	names?: Record<string, string>;
	/** What Casey's own posts of each year say, word by word, by year: worked out when the site is built. */
	words?: Record<string, YearWords>;
}

/**
 * What one year of Casey's own posts says. Casey's own words only: nothing an AI wrote (a post stated
 * as entirely an AI's, a run marked `<ai>`) and nothing quoted from someone else. Common words (the,
 * and, with) are left out.
 */
export interface YearWords {
	/** The words that are this year's: used more than Casey's other years would predict. Most used first, with how often. */
	top: [string, number][];
	/** Words used this year and in no year before it, most used first. */
	fresh: string[];
	/** The word that belongs to each month, January first: used there more than anywhere else in the year. */
	months: (string | null)[];
	/** Different words used. */
	distinct: number;
	/** Words used exactly once. */
	once: number;
	/** The longest of the words used once. */
	onceSome: string[];
	/** Emoji, most used first, with how often. */
	emoji: [string, number][];
	/** Questions asked, and the newest of them: each with its post's address. */
	asked: number;
	questions: [string, string][];
	/** Asides in parentheses. */
	asides: number;
	/** Marks doubled up: "??", "!!", "?!". */
	doubled: number;
	/** Words with a letter held ("soooo"): how many times, and the longest. */
	stretched: [number, string[]];
	/** Words in capitals that Casey also writes small ("LOVE", not "NYT"): how many times, and the most used. */
	shouted: [number, string[]];
	/** What the year's pictures show, from the words that describe them: in how many pictures each. */
	seen: [string, number][];
}

/** The stats as everyone gets them: nothing about whose posts a like, repost, reply or bookmark answers. */
export function withoutPeople(data: StatsData): StatsData {
	// Nor how their posts begin: the page everyone gets names Casey's own posts only.
	return { entries: data.entries.map(({ a: _a, o: _o, k: _k, ...entry }) => (entry.s ? (({ l: _l, ...rest }) => rest)(entry) : entry)), tagNames: data.tagNames, people: {}, ...(data.words ? { words: data.words } : {}) };
}

export interface StatRow {
	label: string;
	/** Where the label goes, such as the lens that lists what the row counts. */
	href?: string;
	/** Words listed in place of the label, each one something to look up. */
	words?: string[];
	values: string[];
	/** A part of the row above. */
	indent?: boolean;
	/** Starts a new group of rows. */
	gap?: boolean;
}

/** A post named in a tooltip. */
export interface TipItem {
	icon?: string;
	text: string;
}

/** The posts behind one bar or mark: the newest few by name, and how many more there are. */
export interface BucketTip {
	items: TipItem[];
	more: number;
}

/** One month of a row's strip: what it is called, its page in the archive, and its posts. */
export interface StripMark {
	label: string;
	href: string;
	tip: BucketTip;
}

export interface ChartBucket {
	/** Said in the tooltip: "March 2024". */
	label: string;
	/** Marked under the axis where it starts something, such as a year. */
	tick?: string;
	values: number[];
	/** The month's page in the posts archive, opened by pressing the bar. */
	href?: string;
	/** The posts counted, named in the tooltip: one list per figure in `values`, under that figure. */
	tips?: BucketTip[];
}

export interface ActivityRow {
	label: string;
	/** What the row stands for where a label can change: a person (`person:<id>`) or an account. */
	id?: string;
	href?: string;
	icon?: string;
	count: number;
	/** Days since the last one. */
	ago: number;
	/** One count per month, oldest first. */
	months: number[];
	/** The months that have posts, in the same places: named in a tooltip, and opening the archive. */
	marks?: (StripMark | undefined)[];
	/** What the row is the sum of, shown when it is opened: a person's accounts and sites. */
	parts?: ActivityRow[];
}

export interface WritingRow {
	label: string;
	href: string;
	icon?: string;
	date: string;
	words: number;
}

/** A series of a chart: its name, and whether it counts other people's posts, drawn apart from Casey's own. */
export interface ChartSeries {
	name: string;
	aside?: boolean;
}

export interface PostStats {
	columns: string[];
	rows: StatRow[];
	/** What `months` counts, figure by figure: Casey's own posts by kind, then likes and reposts. */
	series: ChartSeries[];
	months: ChartBucket[];
	/** What `wordMonths` counts: Casey's own posts by kind. */
	wordSeries: ChartSeries[];
	wordMonths: ChartBucket[];
	/** Kinds of Casey's own posts. */
	types: ActivityRow[];
	/** Kinds of other people's posts brought back: likes, reposts. */
	saved: ActivityRow[];
	tags: ActivityRow[];
	people: ActivityRow[];
	recent: WritingRow[];
	longest: WritingRow[];
}

/**
 * Casey's own post, as opposed to someone else's brought back to the site (a like, a plain repost).
 * A quote is Casey's own. The page is mainly about these; the others are counted apart.
 */
export const isOwn = (entry: Pick<StatEntry, 's'>) => !entry.s;
/** What an entry is listed as: a quote is its own kind whatever folder it is filed in. */
const kindOf = (entry: StatEntry) => (entry.q ? 'quotation' : entry.t);

const WORD = /[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu;

/** Words a reader would read: no markup, addresses, code fences or front matter. */
export function countWords(content: string): number {
	const text = content
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/https?:\/\/\S+/g, ' ')
		.replace(/&[a-z#0-9]+;/gi, ' ');
	return text.match(WORD)?.length ?? 0;
}

/**
 * Whether Casey wrote the post: anything but a like, or a repost with no words added, which are
 * someone else's post brought back to the site, or a block saved on Are.na, which is mostly found
 * pictures and links. A channel Casey keeps there is a collection, and counts. The stats page and the
 * feed's "by Casey" share it.
 */
export function authored(post: { type: string; content: string; properties?: Record<string, unknown[]> }): boolean {
	if (post.type === 'bookmark' && String(post.properties?.['pesos-source']?.[0] ?? '').startsWith('arena:')) return false;
	return post.type !== 'like' && !(post.type === 'repost' && !countWords(post.content));
}

const ENTITIES: Record<string, string> = { amp: '&', quot: '"', apos: "'", lt: '<', gt: '>', nbsp: ' ' };

function entity(name: string): string | undefined {
	if (name[0] !== '#') return ENTITIES[name.toLowerCase()];
	const code = /^#x/i.test(name) ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
	return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : undefined;
}

/** A few words that name a post with no title. */
export function plainExcerpt(content: string, length = 60): string {
	const text = content
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name: string) => entity(name) ?? whole)
		.replace(/[#*_>`]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	if (text.length <= length) return text;
	const cut = text.slice(0, length);
	return `${cut.slice(0, Math.max(cut.lastIndexOf(' '), length / 2)).trimEnd()}…`;
}

const DAY = 86_400_000;
const dayNumber = (day: string) => Math.floor(Date.UTC(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10)) / DAY);
const todayNumber = (now: Date) => Math.floor(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / DAY);
const monthIndex = (day: string) => +day.slice(0, 4) * 12 + (+day.slice(5, 7) - 1);
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const TIP_ITEMS = 5;
/** How many each list names where a tooltip holds several, and where it holds many. */
const TIP_ITEMS_EACH = 3;
const TIP_ITEMS_MANY = 2;
const iconOf = (entry: StatEntry) => POST_TYPE_EMOJI[kindOf(entry) as keyof typeof POST_TYPE_EMOJI];

/**
 * The posts behind a bar or mark, for its tooltip: the newest few that can be named, and a count
 * of the rest. `say` words an entry differently, such as with whose post it answers.
 */
export function bucketTip(list: StatEntry[], say: (entry: StatEntry) => string | undefined = (entry) => entry.l, most = TIP_ITEMS): BucketTip {
	const items: TipItem[] = [];
	for (const entry of list.toSorted((a, b) => b.d.localeCompare(a.d))) {
		const text = say(entry);
		if (text) items.push({ icon: iconOf(entry), text });
		if (items.length === most) break;
	}
	return { items, more: list.length - items.length };
}

/** The tooltip lists of a bar: `behind` holds the posts behind each of its figures, in order. */
export function bucketTips(behind: StatEntry[][], say?: (entry: StatEntry) => string | undefined): BucketTip[] {
	const most = behind.length > 3 ? TIP_ITEMS_MANY : behind.length > 1 ? TIP_ITEMS_EACH : TIP_ITEMS;
	return behind.map((list) => bucketTip(list, say, most));
}

/** A month by its count from year 0: its name, and its page in the posts archive. */
export function monthPlace(month: number): { label: string; href: string } {
	const year = Math.floor(month / 12);
	return { label: `${MONTHS[month % 12]} ${year}`, href: `/${year}/${String((month % 12) + 1).padStart(2, '0')}/` };
}

/**
 * Entries counted under each of their keys, month by month from `first`: what an activity table's
 * row is made of. Shared with the people page.
 */
export function tallyMonths<E extends StatEntry & { age: number }, K>(list: E[], keys: (entry: E) => K[], first: number, span: number, say?: (entry: StatEntry) => string | undefined) {
	const found = new Map<K, { count: number; ago: number; months: number[]; held: Map<number, E[]> }>();
	for (const entry of list) {
		const at = monthIndex(entry.d) - first;
		for (const key of keys(entry)) {
			const row = found.get(key) ?? { count: 0, ago: Infinity, months: Array<number>(span).fill(0), held: new Map<number, E[]>() };
			row.count++;
			row.ago = Math.min(row.ago, entry.age);
			row.months[at]++;
			row.held.set(at, [...(row.held.get(at) ?? []), entry]);
			found.set(key, row);
		}
	}
	return new Map(
		[...found].map(([key, { held, ...row }]) => {
			const marks = Array<StripMark | undefined>(span).fill(undefined);
			for (const [at, entries] of held) marks[at] = { ...monthPlace(first + at), tip: bucketTip(entries, say) };
			return [key, { ...row, marks }] as const;
		})
	);
}

const number = (n: number) => Math.round(n).toLocaleString('en-US');
const share = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '–');
const capital = (word: string) => word.charAt(0).toUpperCase() + word.slice(1);

/** "today", "3d", "5w", "8mo", "2y": how long since something last happened. */
export function agoLabel(days: number): string {
	if (days <= 0) return 'today';
	if (days < 14) return `${days}d`;
	if (days < 70) return `${Math.round(days / 7)}w`;
	if (days < 350) return `${Math.round(days / 30.44)}mo`;
	return `${Math.max(1, Math.round(days / 365.25))}y`;
}

/** Kinds of Casey's own posts in the order the charts stack them from the baseline; kinds not named here come after, as one. */
const CHART_KINDS = ['photo', 'note', 'reply', 'quotation', 'article', 'bookmark'];
/** Other people's posts brought back, stacked on top. */
const CHART_ASIDE = ['like', 'repost'];

const WINDOWS: { label: string; days: number }[] = [
	{ label: '30 days', days: 30 },
	{ label: '1 year', days: 365 },
	{ label: 'All time', days: Infinity }
];

export function postStats(data: StatsData, now: Date = new Date()): PostStats {
	const today = todayNumber(now);
	// Oldest first; a post dated ahead of today (a time zone's doing) counts as today.
	const entries = data.entries.map((entry) => ({ ...entry, age: Math.max(0, today - dayNumber(entry.d)) })).sort((a, b) => b.age - a.age);
	const empty: PostStats = { columns: WINDOWS.map(({ label }) => label), rows: [], series: [], months: [], wordSeries: [], wordMonths: [], types: [], saved: [], tags: [], people: [], recent: [], longest: [] };
	if (!entries.length) return empty;

	const column = (measure: (within: typeof entries) => string) => WINDOWS.map(({ days }) => measure(entries.filter((entry) => entry.age < days)));
	const own = (list: typeof entries) => list.filter(isOwn);
	const count = (list: typeof entries, type: string) => list.filter((entry) => entry.s && entry.t === type).length;
	const words = (list: typeof entries) => own(list).reduce((sum, entry) => sum + entry.w, 0);
	const rows: StatRow[] = [
		{ label: 'Posts', values: column((list) => number(own(list).length)) },
		{ label: 'Days with a post', values: column((list) => number(new Set(own(list).map((entry) => entry.d)).size)) },
		{ label: 'Words', gap: true, values: column((list) => number(words(list))) },
		{ label: 'Words per post', values: column((list) => (own(list).length ? number(words(list) / own(list).length) : '–')) },
		{ label: 'With pictures ÷ posts', gap: true, values: column((list) => share(own(list).filter((entry) => entry.p).length, own(list).length)) },
		{ label: 'On Mastodon ÷ posts', values: column((list) => share(own(list).filter((entry) => entry.n?.includes('mastodon')).length, own(list).length)) },
		{ label: 'On Bluesky ÷ posts', values: column((list) => share(own(list).filter((entry) => entry.n?.includes('bluesky')).length, own(list).length)) },
		// Other people's posts, counted apart from Casey's own.
		{ label: 'Likes', gap: true, values: column((list) => number(count(list, 'like'))) },
		{ label: 'Reposts', values: column((list) => number(count(list, 'repost'))) }
	];

	// One bucket per month, from the first post's month to this one.
	const first = monthIndex(entries[0].d);
	const last = Math.max(now.getFullYear() * 12 + now.getMonth(), monthIndex(entries[entries.length - 1].d));
	const span = last - first + 1;
	const bucketOf = (entry: StatEntry) => monthIndex(entry.d) - first;
	const inMonth = Array.from({ length: span }, () => [] as typeof entries);
	for (const entry of entries) inMonth[bucketOf(entry)].push(entry);
	const bucket = (index: number, values: number[], behind: StatEntry[][]): ChartBucket => {
		const { label, href } = monthPlace(first + index);
		return { label, values, ...((first + index) % 12 === 0 || index === 0 ? { tick: label.slice(-4) } : {}), ...(behind.some((list) => list.length) ? { href, tips: bucketTips(behind) } : {}) };
	};
	const kind = (type: string): Pick<ActivityRow, 'label' | 'href' | 'icon'> => ({
		label: type === 'quotation' ? 'Quotes' : capital(POST_TYPE_PLURALS[type] ?? type),
		// Quotes are filed as notes or reposts, so they have no archive page of their own.
		...(type === 'quotation' ? {} : { href: `/type/${POST_TYPE_PLURALS[type] ?? type}/` }),
		icon: POST_TYPE_EMOJI[type as keyof typeof POST_TYPE_EMOJI]
	});
	// Each kind its own series, in a fixed order so a kind keeps its look; the kinds left over share one.
	const ownKinds = new Set(entries.filter(isOwn).map(kindOf));
	const named = CHART_KINDS.filter((type) => ownKinds.has(type));
	const rest = [...ownKinds].filter((type) => !CHART_KINDS.includes(type));
	const ownSeries: { name: string; has: (entry: StatEntry) => boolean }[] = [
		...named.map((type) => ({ name: kind(type).label, has: (entry: StatEntry) => isOwn(entry) && kindOf(entry) === type })),
		...(rest.length ? [{ name: rest.length === 1 ? kind(rest[0]).label : 'Other', has: (entry: StatEntry) => isOwn(entry) && rest.includes(kindOf(entry)) }] : [])
	];
	const asideKinds = new Set(entries.filter((entry) => !isOwn(entry)).map((entry) => entry.t));
	const asideSeries = [...CHART_ASIDE.filter((type) => asideKinds.has(type)), ...[...asideKinds].filter((type) => !CHART_ASIDE.includes(type))].map((type) => ({
		// A kind Casey also posts (bookmarks, since Are.na saves came in) is told apart by name: a chart can't hold two series called the same.
		name: ownSeries.some(({ name }) => name === kind(type).label) ? `Others’ ${kind(type).label.toLowerCase()}` : kind(type).label,
		has: (entry: StatEntry) => !isOwn(entry) && entry.t === type
	}));
	const postSeries = [...ownSeries, ...asideSeries];
	// Kinds that never carry words, such as bare photos, would only crowd the words legend.
	const wordSeries = ownSeries.filter(({ has }) => entries.some((entry) => entry.w && has(entry)));

	const activity = <K extends string>(from: typeof entries, keys: (entry: StatEntry) => K[], describe: (key: K) => Pick<ActivityRow, 'label' | 'href' | 'icon'>): ActivityRow[] =>
		[...tallyMonths(from, keys, first, span)].map(([key, row]) => ({ ...describe(key), ...row })).sort((a, b) => b.count - a.count || a.ago - b.ago || a.label.localeCompare(b.label));

	const types = activity(entries.filter(isOwn), (entry) => [kindOf(entry)], kind);
	const saved = activity(entries.filter((entry) => entry.s), (entry) => [entry.t], kind);
	const tags = activity(
		entries.filter(isOwn),
		(entry) => entry.g ?? [],
		(tag) => ({ label: `#${data.tagNames[tag] ?? tag}`, href: `/tags/${encodeURIComponent(tag)}/` })
	);
	// Whose posts were liked, reposted or answered.
	const people = activity(
		entries,
		(entry) => (entry.a ? [entry.a] : []),
		(handle) => ({ label: handle, href: data.people[handle] })
	);

	const writing = entries
		.filter((entry) => isOwn(entry) && entry.h)
		.map((entry): WritingRow => ({ label: entry.l || capital(kindOf(entry)), href: entry.h!, icon: POST_TYPE_EMOJI[kindOf(entry) as keyof typeof POST_TYPE_EMOJI], date: entry.d, words: entry.w }));

	return {
		columns: empty.columns,
		rows,
		series: [...ownSeries.map(({ name }) => ({ name })), ...asideSeries.map(({ name }) => ({ name, aside: true }))],
		months: inMonth.map((list, index) => {
			const behind = postSeries.map(({ has }) => list.filter(has));
			return bucket(index, behind.map((part) => part.length), behind);
		}),
		wordSeries: wordSeries.map(({ name }) => ({ name })),
		wordMonths: inMonth.map((list, index) => {
			const behind = wordSeries.map(({ has }) => list.filter(has));
			return bucket(index, behind.map((part) => part.reduce((sum, entry) => sum + entry.w, 0)), behind);
		}),
		types,
		saved,
		tags,
		people,
		recent: writing.toReversed(),
		longest: writing.toSorted((a, b) => b.words - a.words)
	};
}
