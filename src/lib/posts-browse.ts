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
	/** The newest photos as the small copies the build makes (`photoThumbPath`), newest first. A copy may be missing. */
	photos: { src: string; alt: string }[];
	/** Casey's own posts in each of the last months, oldest first, a count per kind in `kinds`' order; and in all. */
	kinds: string[];
	months: number[][];
	posts: number;
}

/** Photos the photos tile shows. */
export const BROWSE_PHOTOS = 3;

/** Where the build puts a picture's small copy (`utils/build-photo-thumbs.ts`), and where the page looks for it. */
export function photoThumbPath(url: string): string {
	const name = (url.split(/[?#]/)[0].split('/').pop() ?? '').replace(/\.[a-z0-9]+$/i, '').replace(/[^a-z0-9_-]+/gi, '-') || 'photo';
	return `/thumbs/photos/${name}.jpg`;
}

/** The kinds the stats tile stacks, from the baseline up; any other kind is counted last, as one. */
export const BROWSE_KINDS = ['article', 'note', 'reply', 'photo'];

/** Months the stats tile draws: two years. */
export const BROWSE_MONTHS = 24;
/** Tags the tags tile names. */
export const BROWSE_TAGS = 5;

interface Dated {
	date: string;
	type: string;
	content: string;
	photo?: { url: string; alt?: string }[];
}

const monthIndex = (date: string) => +date.slice(0, 4) * 12 + (+date.slice(5, 7) - 1);

/**
 * Posts in each of the `count` months ending with the newest post's month, oldest first, each month
 * as a count per kind: the kinds named in `BROWSE_KINDS` that occur, then one for all the rest.
 */
export function monthCounts(posts: { date: string; type: string }[], count = BROWSE_MONTHS): { kinds: string[]; months: number[][] } {
	const last = Math.max(0, ...posts.map((post) => monthIndex(post.date)));
	const recent = posts.filter((post) => last - monthIndex(post.date) < count);
	const types = new Set(recent.map((post) => post.type));
	const named = BROWSE_KINDS.filter((type) => types.has(type));
	const other = [...types].some((type) => !named.includes(type));
	const kinds = [...named, ...(other ? ['other'] : [])];
	const months = Array.from({ length: count }, () => Array<number>(kinds.length).fill(0));
	for (const post of recent) months[count - 1 - (last - monthIndex(post.date))][named.includes(post.type) ? named.indexOf(post.type) : named.length]++;
	return { kinds, months };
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
export function browseCounts(posts: Dated[], own: (post: Dated) => boolean): Pick<PostsBrowse, 'photoYears' | 'photoCount' | 'photos' | 'kinds' | 'months' | 'posts'> {
	const photos = posts.filter((post) => post.type === 'photo');
	const newest = photos.filter((post) => post.photo?.[0]?.url).toSorted((a, b) => b.date.localeCompare(a.date)).slice(0, BROWSE_PHOTOS);
	const mine = posts.filter(own);
	return {
		photoYears: yearCounts(photos.map((post) => post.date)),
		photoCount: photos.length,
		photos: newest.map((post) => ({ src: photoThumbPath(post.photo![0].url), alt: post.photo![0].alt ?? '' })),
		...monthCounts(mine),
		posts: mine.length
	};
}
