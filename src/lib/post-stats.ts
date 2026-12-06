// The numbers behind /posts/stats/. Pure and client-safe: the page is prerendered with one compact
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
	/** Carries a picture or a video. */
	p?: 1;
	/** Networks the post went to, or came from. */
	n?: StatNetwork[];
	/** Tags, lower case. */
	g?: string[];
	/** Whose post a like, repost or reply answers: a handle. */
	a?: string;
	/** Whose site a like, repost, reply or bookmark answers, when no account is known: `example.com`, `github.com/name`. */
	o?: string;
	/** Address and a few words naming it, for posts Casey wrote. */
	h?: string;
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
}

export interface StatRow {
	label: string;
	values: string[];
	/** A part of the row above. */
	indent?: boolean;
	/** Starts a new group of rows. */
	gap?: boolean;
}

export interface ChartBucket {
	/** Said in the tooltip: "March 2024". */
	label: string;
	/** Marked under the axis where it starts something, such as a year. */
	tick?: string;
	values: number[];
}

export interface ActivityRow {
	label: string;
	href?: string;
	icon?: string;
	count: number;
	/** Days since the last one. */
	ago: number;
	/** One count per month, oldest first. */
	months: number[];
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

export interface PostStats {
	columns: string[];
	rows: StatRow[];
	months: ChartBucket[];
	wordMonths: ChartBucket[];
	types: ActivityRow[];
	tags: ActivityRow[];
	people: ActivityRow[];
	recent: WritingRow[];
	longest: WritingRow[];
}

const SAVED = new Set(['like', 'repost']);
/** A post in Casey's own words, as opposed to a like or a repost of someone else's. */
export const isWritten = (type: string) => !SAVED.has(type);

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

/** A few words that name a post with no title. */
export function plainExcerpt(content: string, length = 60): string {
	const text = content
		.replace(/```[\s\S]*?```/g, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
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

const WINDOWS: { label: string; days: number }[] = [
	{ label: '30 days', days: 30 },
	{ label: '1 year', days: 365 },
	{ label: 'All time', days: Infinity }
];

export function postStats(data: StatsData, now: Date = new Date()): PostStats {
	const today = todayNumber(now);
	// Oldest first; a post dated ahead of today (a time zone's doing) counts as today.
	const entries = data.entries.map((entry) => ({ ...entry, age: Math.max(0, today - dayNumber(entry.d)) })).sort((a, b) => b.age - a.age);
	const empty: PostStats = { columns: WINDOWS.map(({ label }) => label), rows: [], months: [], wordMonths: [], types: [], tags: [], people: [], recent: [], longest: [] };
	if (!entries.length) return empty;

	const column = (measure: (within: typeof entries) => string) => WINDOWS.map(({ days }) => measure(entries.filter((entry) => entry.age < days)));
	const written = (list: typeof entries) => list.filter((entry) => isWritten(entry.t));
	const words = (list: typeof entries) => written(list).reduce((sum, entry) => sum + entry.w, 0);
	const rows: StatRow[] = [
		{ label: 'Posts', values: column((list) => number(list.length)) },
		{ label: 'Written', indent: true, values: column((list) => number(written(list).length)) },
		{ label: 'Likes and reposts', indent: true, values: column((list) => number(list.length - written(list).length)) },
		{ label: 'Days with a post', values: column((list) => number(new Set(list.map((entry) => entry.d)).size)) },
		{ label: 'Words', gap: true, values: column((list) => number(words(list))) },
		{ label: 'Words per post', values: column((list) => (written(list).length ? number(words(list) / written(list).length) : '–')) },
		{ label: 'With pictures ÷ written', gap: true, values: column((list) => share(written(list).filter((entry) => entry.p).length, written(list).length)) },
		{ label: 'On Mastodon ÷ all', values: column((list) => share(list.filter((entry) => entry.n?.includes('mastodon')).length, list.length)) },
		{ label: 'On Bluesky ÷ all', values: column((list) => share(list.filter((entry) => entry.n?.includes('bluesky')).length, list.length)) }
	];

	// One bucket per month, from the first post's month to this one.
	const first = monthIndex(entries[0].d);
	const last = Math.max(now.getFullYear() * 12 + now.getMonth(), monthIndex(entries[entries.length - 1].d));
	const span = last - first + 1;
	const bucketOf = (entry: StatEntry) => monthIndex(entry.d) - first;
	const bucket = (index: number, values: number[]): ChartBucket => {
		const month = (first + index) % 12;
		const year = Math.floor((first + index) / 12);
		return { label: `${MONTHS[month]} ${year}`, values, ...(month === 0 || index === 0 ? { tick: String(year) } : {}) };
	};
	const postCounts = Array.from({ length: span }, () => [0, 0]);
	const wordCounts = Array.from({ length: span }, () => [0]);
	for (const entry of entries) {
		const at = bucketOf(entry);
		postCounts[at][isWritten(entry.t) ? 0 : 1]++;
		if (isWritten(entry.t)) wordCounts[at][0] += entry.w;
	}

	const activity = <K extends string>(keys: (entry: StatEntry) => K[], describe: (key: K) => Pick<ActivityRow, 'label' | 'href' | 'icon'>): ActivityRow[] => {
		const found = new Map<K, { count: number; ago: number; months: number[] }>();
		for (const entry of entries) {
			for (const key of keys(entry)) {
				const row = found.get(key) ?? { count: 0, ago: Infinity, months: Array<number>(span).fill(0) };
				row.count++;
				row.ago = Math.min(row.ago, entry.age);
				row.months[bucketOf(entry)]++;
				found.set(key, row);
			}
		}
		return [...found].map(([key, row]) => ({ ...describe(key), ...row })).sort((a, b) => b.count - a.count || a.ago - b.ago || a.label.localeCompare(b.label));
	};

	const types = activity(
		(entry) => [entry.t],
		(type) => ({ label: capital(POST_TYPE_PLURALS[type] ?? type), href: `/type/${POST_TYPE_PLURALS[type] ?? type}/`, icon: POST_TYPE_EMOJI[type as keyof typeof POST_TYPE_EMOJI] })
	);
	const tags = activity(
		(entry) => entry.g ?? [],
		(tag) => ({ label: `#${data.tagNames[tag] ?? tag}`, href: `/tags/${encodeURIComponent(tag)}/` })
	);
	const people = activity(
		(entry) => (entry.a ? [entry.a] : []),
		(handle) => ({ label: handle, href: data.people[handle] })
	);

	const writing = entries
		.filter((entry) => isWritten(entry.t) && entry.h)
		.map((entry): WritingRow => ({ label: entry.l || capital(entry.t), href: entry.h!, icon: POST_TYPE_EMOJI[entry.t as keyof typeof POST_TYPE_EMOJI], date: entry.d, words: entry.w }));

	return {
		columns: empty.columns,
		rows,
		months: postCounts.map((values, index) => bucket(index, values)),
		wordMonths: wordCounts.map((values, index) => bucket(index, values)),
		types,
		tags,
		people,
		recent: writing.toReversed(),
		longest: writing.toSorted((a, b) => b.words - a.words)
	};
}
