// What the tiles at the top of /posts draw: the other ways into the posts, each as a few numbers.

export interface PostsBrowse {
	/** Each series and how far it has come, in the outlines' order. */
	series: { name: string; published: number; total: number }[];
	/** The most used tags, most used first, and how many tags there are in all. */
	tags: { name: string; count: number }[];
	tagCount: number;
	/** Photo posts in each year, oldest first with no year skipped, and in all. */
	photoYears: { year: string; count: number }[];
	photoCount: number;
	/** Casey's own posts in each of the last months, oldest first, and in all. */
	months: number[];
	posts: number;
}

/** Months the stats tile draws: two years. */
export const BROWSE_MONTHS = 24;
/** Tags the tags tile names. */
export const BROWSE_TAGS = 5;

interface Dated {
	date: string;
	type: string;
	content: string;
}

const monthIndex = (date: string) => +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1);

/** Posts in each of the `count` months ending with the newest post's month, oldest first. */
export function monthCounts(dates: string[], count = BROWSE_MONTHS): number[] {
	const months = Array<number>(count).fill(0);
	if (!dates.length) return months;
	const last = Math.max(...dates.map(monthIndex));
	for (const date of dates) {
		const at = count - 1 - (last - monthIndex(date));
		if (at >= 0) months[at]++;
	}
	return months;
}

/** Posts in each year from the first that has any to the last, with the empty years between. */
export function yearCounts(dates: string[]): { year: string; count: number }[] {
	const counts = new Map<number, number>();
	for (const date of dates) counts.set(+date.slice(0, 4), (counts.get(+date.slice(0, 4)) ?? 0) + 1);
	if (!counts.size) return [];
	const years = [...counts.keys()];
	const out: { year: string; count: number }[] = [];
	for (let year = Math.min(...years); year <= Math.max(...years); year++) out.push({ year: String(year), count: counts.get(year) ?? 0 });
	return out;
}

/** The parts of the tiles that come from the posts alone; series and tags are added where the tag tree is at hand. */
export function browseCounts(posts: Dated[], own: (post: Dated) => boolean): Pick<PostsBrowse, 'photoYears' | 'photoCount' | 'months' | 'posts'> {
	const photos = posts.filter((post) => post.type === 'photo').map((post) => post.date);
	const mine = posts.filter(own).map((post) => post.date);
	return { photoYears: yearCounts(photos), photoCount: photos.length, months: monthCounts(mine), posts: mine.length };
}
