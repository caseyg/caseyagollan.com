// A list of posts as rows, a date over each day's posts, worked out from the feed's index alone, so a list of thousands can be scrolled from end to end before any of them is fetched.
import type { PostType } from './posts-filter';

/** How many posts are fetched at a time. */
export const STREAM_BATCH = 20;

/** Roughly how tall a post of each type is drawn, on a phone and on a wide window alike, until it is there to be measured. */
const TALL: Partial<Record<PostType, number>> = { photo: 680, video: 640, article: 290, repost: 460, reply: 480, note: 400, bookmark: 350, quotation: 240 };
const HEAD = 78;
/** The mark between two posts of a day. */
const DIVIDER = 80;

export interface StreamRow {
	/** The day a date row names, `YYYY-MM-DD`; a post's row has the post's place in the list instead. */
	day?: string;
	post: number;
	/** Not the first of its day, so it comes after a divider. */
	next?: boolean;
}

export interface StreamPlan {
	rows: StreamRow[];
	/** Each row's height, as a guess. */
	sizes: number[];
	/** The date row over each row; a date row's own place for itself. */
	heads: number[];
	/** Every month with a post, newest first, as `YYYY-MM`, and its first row. */
	months: [month: string, row: number][];
	/** Each post's row. */
	at: number[];
}

/** `days` and `types` hold one of each for every post in the list, newest first. */
export function streamPlan(days: string[], types: PostType[][]): StreamPlan {
	const plan: StreamPlan = { rows: [], sizes: [], heads: [], months: [], at: [] };
	let head = 0;
	days.forEach((day, post) => {
		const first = !post || days[post - 1] !== day;
		if (first) {
			head = plan.rows.length;
			if (plan.months.at(-1)?.[0] !== day.slice(0, 7)) plan.months.push([day.slice(0, 7), head]);
			plan.rows.push({ day, post });
			plan.sizes.push(HEAD);
			plan.heads.push(head);
		}
		plan.at.push(plan.rows.length);
		plan.rows.push({ post, ...(first ? {} : { next: true }) });
		plan.sizes.push((TALL[types[post]?.[0]] ?? 380) + (first ? 0 : DIVIDER));
		plan.heads.push(head);
	});
	return plan;
}

/** Where each row begins when one lies under another, and at the end where the last one stops. */
export function stackRows(heights: ArrayLike<number>): Float64Array {
	const tops = new Float64Array(heights.length + 1);
	for (let i = 0; i < heights.length; i++) tops[i + 1] = tops[i] + heights[i];
	return tops;
}

export const entriesPath = (version: string, places: number[]): string => `/posts/feed-data/entries.json?v=${version}&at=${places.join(',')}`;

/** A short name for exactly these entries in this order. */
export function feedVersion(entries: { date: string; slug: string }[]): string {
	let hash = 0x811c9dc5;
	for (const { date, slug } of entries) for (const char of `${date} ${slug}\n`) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
	return (hash >>> 0).toString(36);
}
