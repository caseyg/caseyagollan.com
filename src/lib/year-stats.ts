// The year layers of /posts/data/: one year of Casey's own posts read several ways (its days, its
// hours, how long the posts ran, against the year before, its words, its biggest day, its pictures).
// Pure and client-safe, worked out from the same small entries as the rest of the page.

import { POST_TYPE_EMOJI } from './posts-types';
import { bucketTip, isOwn, type BucketTip, type ChartBucket, type StatEntry, type StatRow, type StatsData, type WritingRow, type YearWords } from './post-stats';

/** One square of a grid: a day, an hour of the week, a picture. */
export interface GridCell {
	/** How much it holds: the square is drawn darker for more. */
	value: number;
	/** Said in the tooltip: "Sunday, March 3". */
	label: string;
	/** Where pressing it goes, such as that day's page. */
	href?: string;
	/** What it counts, by name. */
	tip?: BucketTip;
	/** Drawn as an outline only: a day still to come, a picture with no description. */
	hollow?: boolean;
	/** Drawn with a ring: the busiest of them. */
	ringed?: boolean;
}

export interface GridRow {
	/** Said at the start of the row: "Jan", "Mon". */
	label?: string;
	/** Places with no square (the 30th of February) are left empty. */
	cells: (GridCell | undefined)[];
	/** A word or two at the end of the row, such as the word that was the month's. */
	note?: string;
}

/** One measure of a year set against the same stretch of the year before. */
export interface CompareRow {
	label: string;
	/** The types of post the row counts, as search names them; none where it counts posts of every type. */
	types?: string[];
	now: number;
	then: number;
}

export interface YearStats {
	/** The last year read; the only one, unless a span of years is. */
	year: number;
	/** The first year read. */
	from: number;
	/** What is read, in words: "2018", "2012–2014". */
	label: string;
	/** Whether the year is still going: the figures run to today. */
	partial: boolean;
	/** Casey's own posts in it, and the words of them. */
	posts: number;
	wordCount: number;
	days: { rows: GridRow[]; figures: StatRow[] };
	hours: { rows: GridRow[]; ticks: { at: number; label: string }[]; figures: StatRow[] };
	lengths: { buckets: ChartBucket[]; figures: StatRow[] };
	/** Against the year before, over the same stretch: undefined for the first year. */
	compare?: { then: string; through?: string; rows: CompareRow[] };
	/** Where the year's posts were first posted: this site, or a network they were brought back from. */
	first: { label: string; value: number; /** The tag of the posts brought back from there, and its page. */ tag?: string; href?: string }[];
	/** Whose words the year's are, where an AI wrote any: Casey's and an AI's. */
	whose?: StatRow[];
	words?: YearWords;
	/** Habits of the year's writing: questions, asides, held letters, capitals. */
	voice: StatRow[];
	biggest?: { label: string; href: string; count: number; rows: (Pick<WritingRow, 'label' | 'href' | 'icon'> & { value: number })[] };
	pictures?: { rows: GridRow[]; figures: StatRow[]; seen: [string, number][] };
	/** Sites the year's posts link to, most first: there only where the data names them, which is for the owner alone. */
	sites: { label: string; href: string; value: number }[];
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const utc = (year: number, month: number, day: number) => new Date(Date.UTC(year, month, day));
const number = (n: number) => Math.round(n).toLocaleString('en-US');
const share = (part: number, whole: number) => (whole ? `${Math.round((100 * part) / whole)}%` : '–');
const plural = (n: number, one: string, many = `${one}s`) => `${number(n)} ${n === 1 ? one : many}`;
/** "Mar 3" */
const shortDay = (day: string) => `${MONTHS[+day.slice(5, 7) - 1].slice(0, 3)} ${+day.slice(8, 10)}`;
/** "Sunday, March 3" */
const longDay = (day: string) => {
	const date = utc(+day.slice(0, 4), +day.slice(5, 7) - 1, +day.slice(8, 10));
	return `${WEEKDAYS[(date.getUTCDay() + 6) % 7]}, ${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
};
const dayHref = (day: string) => `/${day.replaceAll('-', '/')}/`;
const hourName = (hour: number) => (hour === 0 ? 'midnight' : hour === 12 ? 'noon' : hour < 12 ? `${hour} AM` : `${hour - 12} PM`);
/** "9:41 PM" */
const clock = (minutes: number) => `${Math.floor(minutes / 60) % 12 || 12}:${String(minutes % 60).padStart(2, '0')} ${minutes < 720 ? 'AM' : 'PM'}`;
const iconOf = (entry: StatEntry) => POST_TYPE_EMOJI[(entry.q ? 'quotation' : entry.t) as keyof typeof POST_TYPE_EMOJI];

/** Posts made within this many minutes of the one before are one sitting. */
const SITTING = 30;
/** Where a post was first posted, and the tag its import gave it (`src/lib/source-tag.ts`). */
const FROM: [StatEntry['f'], string, string?][] = [[undefined, 'This site'], ['b', 'Bluesky', 'bluesky'], ['m', 'Mastodon', 'mastodon'], ['t', 'Twitter', 'twitter']];
/** A cloud of what the pictures show needs this many words to say anything. */
const SEEN_LEAST = 8;

export interface YearsOverview {
	/** A row per year from the first to this one, a square per week: years with nothing are rows too. */
	rows: (GridRow & { year: number })[];
	figures: StatRow[];
}

/** Every year at once, a square per week: where the posting was, and where it stopped. */
export function yearsOverview(data: StatsData, now: Date = new Date()): YearsOverview {
	const today = iso(utc(now.getFullYear(), now.getMonth(), now.getDate()));
	const own = data.entries.filter((entry) => isOwn(entry) && entry.d <= today).sort((a, b) => a.d.localeCompare(b.d));
	if (!own.length) return { rows: [], figures: [] };
	const first = +own[0].d.slice(0, 4);
	const last = +today.slice(0, 4);
	const weekOf = (day: string) => Math.min(52, Math.floor((Date.parse(day) - Date.parse(`${day.slice(0, 4)}-01-01`)) / DAY / 7));
	const weeks = new Map<string, StatEntry[]>();
	const counts = new Map<number, number>();
	for (const entry of own) {
		const key = `${entry.d.slice(0, 4)}:${weekOf(entry.d)}`;
		weeks.set(key, [...(weeks.get(key) ?? []), entry]);
		counts.set(+entry.d.slice(0, 4), (counts.get(+entry.d.slice(0, 4)) ?? 0) + 1);
	}
	const rows = Array.from({ length: last - first + 1 }, (_, at) => {
		const year = first + at;
		return {
			year,
			label: String(year),
			cells: Array.from({ length: 53 }, (_, week): GridCell | undefined => {
				const start = iso(new Date(Date.parse(`${year}-01-01`) + week * 7 * DAY));
				if (+start.slice(0, 4) !== year) return undefined;
				const posts = weeks.get(`${year}:${week}`) ?? [];
				return { value: posts.length, label: `Week of ${shortDay(start)}, ${year}`, ...(posts.length ? { tip: bucketTip(posts) } : {}), ...(start > today ? { hollow: true } : {}) };
			})
		};
	});
	// The longest time with nothing posted, between two posts.
	let quiet = { length: 0, from: '', to: '' };
	for (let at = 1; at < own.length; at++) {
		const length = Math.round((Date.parse(own[at].d) - Date.parse(own[at - 1].d)) / DAY);
		if (length > quiet.length) quiet = { length, from: own[at - 1].d, to: own[at].d };
	}
	const busiest = [...counts].reduce((most, year) => (year[1] > most[1] ? year : most));
	const full = (day: string) => `${shortDay(day)}, ${day.slice(0, 4)}`;
	return {
		rows,
		figures: [
			{ label: 'First post', values: [full(own[0].d)] },
			{ label: 'Busiest year', values: [`${busiest[0]}`] },
			{ label: plural(busiest[1], 'post'), indent: true, values: [''] },
			...(quiet.length > 30 ? [{ label: 'Longest quiet', values: [plural(quiet.length, 'day')] }, { label: `${full(quiet.from)} – ${full(quiet.to)}`, indent: true, values: [''] }] : [])
		]
	};
}

/** The year an address names (`?year=2018`), when it is one of the years with posts. */
export function yearInAddress(href: string, years: number[]): number | undefined {
	const named = new URL(href).searchParams.get('year');
	return named && /^\d{4}$/.test(named) && years.includes(+named) ? +named : undefined;
}

/** The years an address names: one (`?year=2018`) or a span (`?year=2012-2014`), each end a year with posts. */
export function spanInAddress(href: string, years: number[]): [number, number] | undefined {
	const named = new URL(href).searchParams.get('year') ?? '';
	const ends = /^(\d{4})(?:-(\d{4}))?$/.exec(named);
	if (!ends) return undefined;
	const [first, last] = [+ends[1], +(ends[2] ?? ends[1])];
	return first <= last && years.includes(first) && years.includes(last) ? [first, last] : undefined;
}

/** The address with a year picked. Every year is named, the newest too, so a link copied this year still opens this year next year. */
export function yearAddress(href: string, year: number, first?: number): string {
	const address = new URL(href);
	address.searchParams.set('year', first !== undefined && first < year ? `${first}-${year}` : String(year));
	return address.href;
}

/** The years that have posts of Casey's own, newest first. */
export function statYears(data: StatsData): number[] {
	return [...new Set(data.entries.filter(isOwn).map((entry) => +entry.d.slice(0, 4)))].filter(Number.isFinite).sort((a, b) => b - a);
}

/** Word counts of posts sorted into stretches that each run about twice the last. */
const LENGTHS: { from: number; label: string; tick: string }[] = [
	{ from: 0, label: 'No words', tick: '0' },
	{ from: 1, label: '1 to 9 words', tick: '1' },
	{ from: 10, label: '10 to 24 words', tick: '10' },
	{ from: 25, label: '25 to 49 words', tick: '25' },
	{ from: 50, label: '50 to 99 words', tick: '50' },
	{ from: 100, label: '100 to 199 words', tick: '100' },
	{ from: 200, label: '200 to 499 words', tick: '200' },
	{ from: 500, label: '500 to 999 words', tick: '500' },
	{ from: 1000, label: '1,000 words or more', tick: '1k' }
];

/** Parts of the day, by the clock where each post was made. */
const PARTS: { label: string; from: number; to: number }[] = [
	{ label: 'Night', from: 0, to: 6 },
	{ label: 'Morning', from: 6, to: 12 },
	{ label: 'Afternoon', from: 12, to: 18 },
	{ label: 'Evening', from: 18, to: 24 }
];

const PICTURES_A_ROW = 25;
const SITES = 10;
/** Posts of the busiest day listed by name; the rest are counted. */
const BIGGEST = 10;

export function yearStats(data: StatsData, year: number, now: Date = new Date()): YearStats {
	return spanStats(data, year, year, now);
}

/** The words of several years as one: counts added up, lists joined newest first. What can't be added truthfully (different words, words used once, each month's word) is left out. */
export function wordsOfYears(all: YearWords[]): YearWords | undefined {
	if (all.length < 2) return all[0];
	const add = (lists: [string, number][][], most: number): [string, number][] => {
		const sums = new Map<string, number>();
		for (const list of lists) for (const [text, count] of list) sums.set(text, (sums.get(text) ?? 0) + count);
		return [...sums].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, most);
	};
	const most = <T>(pick: (words: YearWords) => T[]) => Math.max(...all.map((words) => pick(words).length));
	const newest = [...all].reverse();
	const some = (pick: (words: YearWords) => string[]) => [...new Set(newest.flatMap(pick))].slice(0, most(pick));
	const sum = (pick: (words: YearWords) => number) => all.reduce((total, words) => total + pick(words), 0);
	return {
		top: add(all.map((words) => words.top), most((words) => words.top)),
		fresh: some((words) => words.fresh),
		months: [],
		distinct: 0,
		once: 0,
		onceSome: [],
		emoji: add(all.map((words) => words.emoji), most((words) => words.emoji)),
		asked: sum((words) => words.asked),
		questions: newest.flatMap((words) => words.questions),
		asides: sum((words) => words.asides),
		doubled: sum((words) => words.doubled),
		stretched: [sum((words) => words.stretched[0]), some((words) => words.stretched[1])],
		shouted: [sum((words) => words.shouted[0]), some((words) => words.shouted[1])],
		seen: add(all.map((words) => words.seen), most((words) => words.seen))
	};
}

/**
 * The same readings over a span of years, `first` to `year`, as one: its days fall on one calendar
 * (every March 3 together), and it is set against the span of the same length before it.
 */
export function spanStats(data: StatsData, first: number, year: number, now: Date = new Date()): YearStats {
	const today = iso(utc(now.getFullYear(), now.getMonth(), now.getDate()));
	const several = first < year;
	const label = several ? `${first}–${year}` : String(year);
	const partial = +today.slice(0, 4) === year;
	const end = partial ? today : `${year}-12-31`;
	const start = `${first}-01-01`;
	/** In the years `a` to `b`, the last of them only as far into it as `through` is into its year. */
	const inSpan = (entry: StatEntry, a: number, b: number, through: string) => {
		const y = +entry.d.slice(0, 4);
		return y >= a && y <= b && (y < b || entry.d.slice(5) <= through.slice(5));
	};
	const inYear = (entry: StatEntry, y: number, through: string) => inSpan(entry, y - (year - first), y, through);
	const own = data.entries.filter((entry) => isOwn(entry) && inYear(entry, year, end)).sort((a, b) => a.d.localeCompare(b.d));
	const byDay = new Map<string, StatEntry[]>();
	for (const entry of own) byDay.set(entry.d, [...(byDay.get(entry.d) ?? []), entry]);

	// The days: a row per month, a square per day, and the longest run and the longest break.
	const yearWords = wordsOfYears(Array.from({ length: year - first + 1 }, (_, at) => data.words?.[String(first + at)]).filter((words) => words !== undefined));
	const byDate = new Map<string, StatEntry[]>();
	if (several) for (const entry of own) byDate.set(entry.d.slice(5), [...(byDate.get(entry.d.slice(5)) ?? []), entry]);
	const days: GridRow[] = several
		? MONTHS.map((month, index) => ({
				label: month.slice(0, 3),
				// A leap year's calendar, so that every February 29 has its square.
				cells: Array.from({ length: 31 }, (_, at) => {
					const date = utc(2024, index, at + 1);
					if (date.getUTCMonth() !== index) return undefined;
					const posts = byDate.get(iso(date).slice(5)) ?? [];
					return { value: posts.length, label: `${month} ${at + 1}, ${label}`, ...(posts.length ? { tip: bucketTip(posts) } : {}) };
				})
			}))
		: MONTHS.map((month, index) => ({
		label: month.slice(0, 3),
		...(yearWords?.months[index] ? { note: yearWords.months[index]! } : {}),
		cells: Array.from({ length: 31 }, (_, at) => {
			const date = utc(year, index, at + 1);
			if (date.getUTCMonth() !== index) return undefined;
			const day = iso(date);
			const posts = byDay.get(day) ?? [];
			return { value: posts.length, label: longDay(day), ...(posts.length ? { href: dayHref(day), tip: bucketTip(posts) } : {}), ...(day > end ? { hollow: true } : {}) };
		})
	}));
	const posted = [...byDay.keys()].sort();
	let run = { length: 0, from: '', to: '' };
	let gap = { length: 0, from: '', to: '' };
	let current = { length: 0, from: '' };
	const dayCount = Math.round((Date.parse(end) - Date.parse(start)) / DAY) + 1;
	let since = start;
	for (let at = 0; at < dayCount; at++) {
		const day = iso(new Date(Date.parse(start) + at * DAY));
		if (byDay.has(day)) {
			current = current.length ? { length: current.length + 1, from: current.from } : { length: 1, from: day };
			if (current.length > run.length) run = { length: current.length, from: current.from, to: day };
			since = iso(new Date(Date.parse(day) + DAY));
		} else {
			current = { length: 0, from: '' };
			const length = Math.round((Date.parse(day) - Date.parse(since)) / DAY) + 1;
			if (length > gap.length) gap = { length, from: since, to: day };
		}
	}
	const dated = (day: string) => (several ? `${shortDay(day)}, ${day.slice(0, 4)}` : shortDay(day));
	const stretch = ({ from, to }: { from: string; to: string }) => (from === to ? dated(from) : `${dated(from)} – ${dated(to)}`);
	const dayFigures: StatRow[] = [
		{ label: 'Days with a post', values: [`${number(posted.length)} of ${number(dayCount)}`] },
		...(run.length ? [{ label: 'Longest run', values: [plural(run.length, 'day')] }, { label: stretch(run), indent: true, values: [''] }] : []),
		...(gap.length ? [{ label: 'Longest break', values: [plural(gap.length, 'day')] }, { label: stretch(gap), indent: true, values: [''] }] : [])
	];

	// The hours of the week: a row per weekday from Monday, a square per hour.
	const timed = own.filter((entry) => entry.u !== undefined);
	const weekday = (entry: StatEntry) => (utc(+entry.d.slice(0, 4), +entry.d.slice(5, 7) - 1, +entry.d.slice(8, 10)).getUTCDay() + 6) % 7;
	const hourOf = (entry: StatEntry) => Math.min(23, Math.floor(entry.u! / 60));
	const slots = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => [] as StatEntry[]));
	for (const entry of timed) slots[weekday(entry)][hourOf(entry)].push(entry);
	const busiest = slots.flatMap((hours, day) => hours.map((list, hour) => ({ day, hour, count: list.length }))).reduce((most, slot) => (slot.count > most.count ? slot : most), { day: 0, hour: 0, count: 0 });
	const hours: GridRow[] = WEEKDAYS.map((name, day) => ({
		label: name.slice(0, 3),
		cells: slots[day].map((list, hour) => ({
			value: list.length,
			label: `${name}s, ${hourName(hour)}`,
			...(list.length ? { tip: bucketTip(list) } : {}),
			...(busiest.count && day === busiest.day && hour === busiest.hour ? { ringed: true } : {})
		}))
	}));
	const partOf = (hour: number) => PARTS.find(({ from, to }) => hour >= from && hour < to)!;
	// Sittings: posts that each came within half an hour of the one before, the same day.
	let sitting = { count: 0, day: '', at: 0 };
	let going = { count: 0, day: '', at: 0, last: 0 };
	for (const entry of [...timed].sort((a, b) => a.d.localeCompare(b.d) || a.u! - b.u!)) {
		going = going.day === entry.d && entry.u! - going.last <= SITTING ? { ...going, count: going.count + 1, last: entry.u! } : { count: 1, day: entry.d, at: entry.u!, last: entry.u! };
		if (going.count > sitting.count) sitting = { count: going.count, day: going.day, at: going.at };
	}
	const hourFigures: StatRow[] = timed.length
		? [
				...(busiest.count ? [{ label: 'Busiest hour', values: [`${WEEKDAYS[busiest.day].slice(0, 3)} ${hourName(busiest.hour)}`] }] : []),
				...(sitting.count > 1 ? [{ label: 'Most in one sitting', values: [plural(sitting.count, 'post')] }, { label: `${dated(sitting.day)}, from ${clock(sitting.at)}`, indent: true, values: [''] }] : []),
				...PARTS.map((part, index) => ({ label: part.label, gap: index === 0, values: [share(timed.filter((entry) => partOf(hourOf(entry)) === part).length, timed.length)] }))
			]
		: [];

	// How long the posts ran.
	const lengthOf = (words: number) => LENGTHS.findLastIndex(({ from }) => words >= from);
	const inLength = LENGTHS.map(() => [] as StatEntry[]);
	for (const entry of own) inLength[lengthOf(entry.w)].push(entry);
	const sortedWords = own.map((entry) => entry.w).sort((a, b) => a - b);
	const median = sortedWords.length ? (sortedWords.length % 2 ? sortedWords[(sortedWords.length - 1) / 2] : (sortedWords[sortedWords.length / 2 - 1] + sortedWords[sortedWords.length / 2]) / 2) : 0;
	const written = own.filter((entry) => entry.w);
	const lengths = {
		buckets: LENGTHS.map(({ label, tick }, index): ChartBucket => ({ label, tick, values: [inLength[index].length], ...(inLength[index].length ? { tips: [bucketTip(inLength[index])] } : {}) })),
		figures: own.length
			? [
					{ label: 'Words in the middle post', values: [number(median)] },
					{ label: 'Words a post', values: [number(own.reduce((sum, entry) => sum + entry.w, 0) / own.length)] },
					{ label: 'Over 100 words', values: [share(written.filter((entry) => entry.w >= 100).length, own.length)] },
					{ label: 'Longest', values: [plural(Math.max(0, ...own.map((entry) => entry.w)), 'word')] }
				]
			: []
	};

	// Against the year before, over the same stretch of it; a span against the span of the same length before.
	const years = year - first + 1;
	const before = data.entries.filter((entry) => inYear(entry, year - years, end));
	const all = data.entries.filter((entry) => inYear(entry, year, end));
	const measure = (list: StatEntry[]): number[] => {
		const mine = list.filter(isOwn);
		return [
			mine.length,
			new Set(mine.map((entry) => entry.d)).size,
			mine.reduce((sum, entry) => sum + entry.w, 0),
			mine.filter((entry) => entry.p).length,
			mine.filter((entry) => entry.t === 'reply').length,
			mine.filter((entry) => entry.q).length,
			list.filter((entry) => entry.s && entry.t === 'like').length,
			list.filter((entry) => entry.s && entry.t === 'repost').length
		];
	};
	const MEASURES = ['Posts', 'Days with a post', 'Words', 'With pictures', 'Replies', 'Quotes', 'Likes', 'Reposts'];
	// A quote is a repost Casey added words to, or a post that quotes another, and search has no type for just those.
	const KINDS: Record<string, string[]> = { 'With pictures': ['photo'], Replies: ['reply'], Quotes: ['repost', 'quotation'], Likes: ['like'], Reposts: ['repost'] };
	const nowFigures = measure(all);
	const thenFigures = measure(before);
	const compare = before.length
		? {
				then: several ? `${first - years}–${first - 1}` : String(year - 1),
				...(partial ? { through: shortDay(end) } : {}),
				rows: MEASURES.map((label, index) => ({ label, ...(KINDS[label] ? { types: KINDS[label] } : {}), now: nowFigures[index], then: thenFigures[index] })).filter(({ now, then }) => now || then)
			}
		: undefined;

	// Where the posts were first posted.
	const firstOn = FROM.map(([mark, label, tag]) => ({ label, value: own.filter((entry) => entry.f === mark).length, ...(tag ? { tag, href: `/tags/${tag}/` } : {}) })).filter(({ value }) => value);

	// Whose words: Casey's, and an AI's where it wrote any.
	const total = own.reduce((sum, entry) => sum + entry.w, 0);
	const ai = own.reduce((sum, entry) => sum + (entry.r ?? 0), 0);
	const whose: StatRow[] | undefined = ai
		? [
				{ label: 'Casey', values: [number(total - ai), share(total - ai, total)] },
				{ label: 'AI', values: [number(ai), share(ai, total)] },
				{ label: 'Posts with an AI’s words', gap: true, values: [number(own.filter((entry) => entry.r).length), share(own.filter((entry) => entry.r).length, own.length)] }
			]
		: undefined;

	// The words and the habits of the writing, from the build.
	const words = yearWords;
	const list = (some: string[]): StatRow[] => (some.length ? [{ label: some.join(', '), words: some, indent: true, values: [''] }] : []);
	const voice: StatRow[] = yearWords
		? [
				...(yearWords.asked ? [{ label: 'Questions asked', href: '/posts/questions/?by=casey', values: [number(yearWords.asked)] }] : []),
				...(yearWords.asides ? [{ label: 'Asides (in parentheses)', href: '/posts/parentheticals/?by=casey', values: [number(yearWords.asides)] }] : []),
				...(yearWords.doubled ? [{ label: 'Marks doubled?? or more!!', values: [number(yearWords.doubled)] }] : []),
				...(yearWords.stretched[0] ? [{ label: 'Letters helllld', values: [number(yearWords.stretched[0])] }, ...list(yearWords.stretched[1])] : []),
				...(yearWords.shouted[0] ? [{ label: 'Words in CAPITALS', href: '/posts/allcaps/?by=casey', values: [number(yearWords.shouted[0])] }, ...list(yearWords.shouted[1])] : [])
			]
		: [];

	// The busiest day.
	const top = [...byDay].reduce<[string, StatEntry[]] | undefined>((most, day) => (!most || day[1].length > most[1].length ? day : most), undefined);
	const biggest =
		top && top[1].length > 1
			? {
					label: several ? `${longDay(top[0])}, ${top[0].slice(0, 4)}` : longDay(top[0]),
					href: dayHref(top[0]),
					count: top[1].length,
					rows: top[1].slice(0, BIGGEST).map((entry) => ({ label: entry.l || 'Untitled', href: entry.h ?? dayHref(top[0]), icon: iconOf(entry), value: entry.w }))
				}
			: undefined;

	// The pictures, in the order they were posted: filled where described.
	const shown = own.filter((entry) => entry.i);
	const squares: GridCell[] = shown.flatMap((entry) =>
		Array.from({ length: entry.i! }, (_, at) => ({ value: at < (entry.x ?? 0) ? 1 : 0, label: longDay(entry.d), href: entry.h, tip: bucketTip([entry]), ...(at < (entry.x ?? 0) ? {} : { hollow: true }) }))
	);
	const described = squares.filter((square) => !square.hollow).length;
	const pictures = squares.length
		? {
				// Every row as wide as a full one, so a year of few pictures keeps them small.
				rows: Array.from({ length: Math.ceil(squares.length / PICTURES_A_ROW) }, (_, row) => ({
					cells: Array.from({ length: PICTURES_A_ROW }, (_, at) => squares[row * PICTURES_A_ROW + at])
				})),
				seen: (yearWords?.seen.length ?? 0) >= SEEN_LEAST ? yearWords!.seen : [],
				figures: [
					{ label: 'Pictures', values: [number(squares.length)] },
					{ label: 'Described', values: [`${number(described)} (${share(described, squares.length)})`] }
				]
			}
		: undefined;

	// The sites linked: only the owner's data names them.
	const siteCounts = new Map<string, number>();
	for (const entry of own) for (const site of entry.k ?? []) siteCounts.set(site, (siteCounts.get(site) ?? 0) + 1);
	const sites = [...siteCounts]
		.sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
		.slice(0, SITES)
		.map(([site, value]) => ({ label: site, href: `https://${site}`, value }));

	return {
		year,
		from: first,
		label,
		partial,
		posts: own.length,
		wordCount: total,
		days: { rows: days, figures: dayFigures },
		hours: { rows: hours, ticks: [0, 6, 12, 18].map((at) => ({ at, label: at === 0 ? '12a' : at === 12 ? '12p' : at < 12 ? `${at}a` : `${at - 12}p` })), figures: hourFigures },
		lengths,
		compare,
		first: firstOn,
		whose,
		words,
		voice,
		biggest,
		pictures,
		sites
	};
}

/** A section of the page as one row: where it is, its name, and the one figure that says the most. */
export interface OutlineRow {
	id: string;
	title: string;
	figure?: string;
}

/**
 * The readings of a year (or span) as rows, each with its headline figure, for the rows the
 * sections fold to and the index beside them. `sited` adds the sites linked, which only the
 * owner's data names.
 */
export function yearOutline(stats: YearStats, sited = false): OutlineRow[] {
	const of = (rows: StatRow[] | undefined, label: string) => rows?.find((row) => row.label === label)?.values[0];
	const number = (n: number) => n.toLocaleString('en-US');
	const posted = of(stats.days.figures, 'Days with a post')?.split(' ')[0];
	const asked = of(stats.voice, 'Questions asked');
	const total = stats.first.reduce((sum, row) => sum + row.value, 0);
	const most = [...stats.first].sort((a, b) => b.value - a.value)[0];
	const a = of(stats.lengths.figures, 'Words a post');
	const posts = stats.compare?.rows.find((row) => row.label === 'Posts');
	const change = posts?.then ? (posts.now >= 2 * posts.then ? `${(posts.now / posts.then).toFixed(1).replace(/\.0$/, '')}× the posts` : `${posts.now >= posts.then ? '+' : '−'}${Math.round((100 * Math.abs(posts.now - posts.then)) / posts.then)}% posts`) : undefined;
	const pictures = of(stats.pictures?.figures, 'Pictures');
	return [
		{ id: 'year-days', title: 'Days', figure: posted ? `${posted} days` : undefined },
		{ id: 'year-hours', title: 'Hours', figure: of(stats.hours.figures, 'Busiest hour') },
		{ id: 'year-words', title: 'Words', figure: stats.words?.top[0]?.[0] },
		{ id: 'year-voice', title: 'Voice', figure: asked ? `${asked} questions` : stats.voice[0]?.values[0] },
		{ id: 'year-questions', title: 'Questions', figure: stats.words?.questions.length ? number(stats.words.questions.length) : undefined },
		{ id: 'year-whose', title: 'Whose words', figure: stats.whose?.[0]?.values[1] ? `${stats.whose[0].values[1]} Casey` : undefined },
		{ id: 'year-from', title: 'First posted on', figure: most && total ? `${most.label} ${Math.round((100 * most.value) / total)}%` : undefined },
		{ id: 'year-lengths', title: 'Lengths', figure: a ? `${a} words a post` : undefined },
		{ id: 'year-compare', title: `Against ${stats.compare?.then ?? (stats.from < stats.year ? `${2 * stats.from - stats.year - 1}–${stats.from - 1}` : stats.year - 1)}`, figure: change },
		{ id: 'year-pictures', title: 'Pictures', figure: pictures },
		{ id: 'year-biggest', title: 'Busiest day', figure: stats.biggest ? `${number(stats.biggest.count)} posts` : undefined },
		...(sited ? [{ id: 'year-sites', title: 'Sites linked', figure: stats.sites.length ? number(stats.sites.length) : undefined }] : [])
	];
}
