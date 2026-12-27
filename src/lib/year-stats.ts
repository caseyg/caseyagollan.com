// The year layers of /posts/stats/: one year of Casey's own posts read several ways (its days, its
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
}

/** One measure of a year set against the same stretch of the year before. */
export interface CompareRow {
	label: string;
	now: number;
	then: number;
}

export interface YearStats {
	year: number;
	/** Whether the year is still going: the figures run to today. */
	partial: boolean;
	days: { rows: GridRow[]; figures: StatRow[] };
	hours: { rows: GridRow[]; ticks: { at: number; label: string }[]; figures: StatRow[] };
	lengths: { buckets: ChartBucket[]; figures: StatRow[] };
	/** Against the year before, over the same stretch: undefined for the first year. */
	compare?: { then: number; through?: string; rows: CompareRow[] };
	words?: YearWords & { monthRows: StatRow[] };
	biggest?: { label: string; href: string; count: number; rows: (Pick<WritingRow, 'label' | 'href' | 'icon'> & { value: number })[] };
	pictures?: { rows: GridRow[]; figures: StatRow[] };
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
const iconOf = (entry: StatEntry) => POST_TYPE_EMOJI[(entry.q ? 'quotation' : entry.t) as keyof typeof POST_TYPE_EMOJI];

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
	const today = iso(utc(now.getFullYear(), now.getMonth(), now.getDate()));
	const partial = +today.slice(0, 4) === year;
	const end = partial ? today : `${year}-12-31`;
	const inYear = (entry: StatEntry, y: number, through: string) => entry.d.slice(0, 4) === String(y) && entry.d.slice(5) <= through.slice(5);
	const own = data.entries.filter((entry) => isOwn(entry) && inYear(entry, year, end)).sort((a, b) => a.d.localeCompare(b.d));
	const byDay = new Map<string, StatEntry[]>();
	for (const entry of own) byDay.set(entry.d, [...(byDay.get(entry.d) ?? []), entry]);

	// The days: a row per month, a square per day, and the longest run and the longest break.
	const days: GridRow[] = MONTHS.map((month, index) => ({
		label: month.slice(0, 3),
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
	const dayCount = Math.round((Date.parse(end) - Date.parse(`${year}-01-01`)) / DAY) + 1;
	let since = `${year}-01-01`;
	for (let at = 0; at < dayCount; at++) {
		const day = iso(new Date(Date.parse(`${year}-01-01`) + at * DAY));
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
	const stretch = ({ from, to }: { from: string; to: string }) => (from === to ? shortDay(from) : `${shortDay(from)} – ${shortDay(to)}`);
	const dayFigures: StatRow[] = [
		{ label: 'Days with a post', values: [`${number(posted.length)} of ${number(dayCount)}`] },
		...(run.length ? [{ label: 'Longest run', values: [plural(run.length, 'day')] }, { label: stretch(run), indent: true, values: [''] }] : []),
		...(gap.length ? [{ label: 'Longest break', values: [plural(gap.length, 'day')] }, { label: stretch(gap), indent: true, values: [''] }] : [])
	];

	// The hours of the week: a row per weekday from Monday, a square per hour.
	const timed = own.filter((entry) => entry.u !== undefined);
	const weekday = (entry: StatEntry) => (utc(+entry.d.slice(0, 4), +entry.d.slice(5, 7) - 1, +entry.d.slice(8, 10)).getUTCDay() + 6) % 7;
	const slots = Array.from({ length: 7 }, () => Array.from({ length: 24 }, () => [] as StatEntry[]));
	for (const entry of timed) slots[weekday(entry)][entry.u!].push(entry);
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
	const hourFigures: StatRow[] = timed.length
		? [
				...(busiest.count ? [{ label: 'Busiest hour', values: [`${WEEKDAYS[busiest.day].slice(0, 3)} ${hourName(busiest.hour)}`] }] : []),
				...PARTS.map((part, index) => ({ label: part.label, gap: index === 0, values: [share(timed.filter((entry) => partOf(entry.u!) === part).length, timed.length)] }))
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

	// Against the year before, over the same stretch of it.
	const before = data.entries.filter((entry) => inYear(entry, year - 1, end));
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
	const nowFigures = measure(all);
	const thenFigures = measure(before);
	const compare = before.length
		? {
				then: year - 1,
				...(partial ? { through: shortDay(end) } : {}),
				rows: MEASURES.map((label, index) => ({ label, now: nowFigures[index], then: thenFigures[index] })).filter(({ now, then }) => now || then)
			}
		: undefined;

	// The words, from the build.
	const yearWords = data.words?.[String(year)];
	const words = yearWords
		? { ...yearWords, monthRows: yearWords.months.flatMap((word, index) => (word ? [{ label: MONTHS[index], values: [word] }] : [])) }
		: undefined;

	// The busiest day.
	const top = [...byDay].reduce<[string, StatEntry[]] | undefined>((most, day) => (!most || day[1].length > most[1].length ? day : most), undefined);
	const biggest =
		top && top[1].length > 1
			? {
					label: longDay(top[0]),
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
		partial,
		days: { rows: days, figures: dayFigures },
		hours: { rows: hours, ticks: [0, 6, 12, 18].map((at) => ({ at, label: at === 0 ? '12a' : at === 12 ? '12p' : at < 12 ? `${at}a` : `${at - 12}p` })), figures: hourFigures },
		lengths,
		compare,
		words,
		biggest,
		pictures,
		sites
	};
}
