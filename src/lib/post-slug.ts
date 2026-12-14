import { getPostPermalink } from './posts-types';

/** A post's address segment, as the composer and editor accept it: letters, numbers and hyphens. */
export const SLUG_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N}-]{0,119}$/u;

/** Turns typed text into a slug: "My Trip, Day 2" becomes "my-trip-day-2". */
export function slugify(value: string, max = 120): string {
	return value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+/, '').slice(0, max).replace(/-+$/, '');
}

/** How long a slug made for a post may be, and how many of its first words it takes when it has no title. */
const READABLE_MAX = 60, FIRST_WORDS = 5;

/** Text with its markup taken away: tags, pictures, link targets, bare addresses and Markdown marks. */
function plainWords(value: string): string {
	return value
		.replace(/<[^>]*>/g, ' ')
		.replace(/(\p{L})['’](\p{L})/gu, '$1$2')
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/\bhttps?:\/\/\S+/gi, ' ')
		.replace(/&[a-z]+;|&#\d+;/gi, ' ')
		.replace(/[*_`~#>|]/g, ' ');
}

/** A slug cut at a whole word once it is longer than `max`. */
function wordCut(slug: string, max: number): string {
	if (slug.length <= max) return slug;
	const cut = slug.slice(0, max + 1);
	const end = cut.lastIndexOf('-');
	return (end > 0 ? cut.slice(0, end) : slug.slice(0, max)).replace(/-+$/, '');
}

/**
 * The slug a new post gets when none is typed: its title, or else the first few words of its
 * text, such as "my-trip-day-2" or "had-the-best-coffee-at". Empty when it has neither, and the
 * caller picks something else.
 */
export function readableSlug(title: string | undefined, text?: string): string {
	const titled = wordCut(slugify(plainWords(title ?? '')), READABLE_MAX);
	if (titled) return titled;
	const words = plainWords(text ?? '').split(/\s+/).filter(word => slugify(word));
	return wordCut(slugify(words.slice(0, FIRST_WORDS).join(' ')), READABLE_MAX);
}

/** The path a post had at an earlier slug, such as /2026/11/14/old-slug/. */
export function postPath(date: string, slug: string): string {
	return `/${date.slice(0, 4)}/${date.slice(5, 7)}/${date.slice(8, 10)}/${slug}/`;
}

/**
 * Where a post moved when its slug changed. A post that still lives at this
 * address wins, so an old slug can be reused by a newer post.
 */
export function movedPost<T extends { date: string; slug: string; previousUrls?: string[] }>(posts: T[], { year, month, day, slug }: { year: string; month: string; day: string; slug: string }): T | undefined {
	const path = `/${year}/${month}/${day}/${slug}/`;
	if (posts.some(post => getPostPermalink(post) === path)) return;
	return posts.find(post => post.previousUrls?.includes(path));
}
