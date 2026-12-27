import { entryFacets, matchesFacets, normalizeFacets, PAGE_SIZE, type FacetEntry, type Facets } from '$lib/posts-filter';
import type { Post } from '$lib/posts-types';

export { PAGE_SIZE };
/** Photos alone show as a gallery, a bigger page since tiles are small. */
export const PHOTO_PAGE_SIZE = 60;
/** A tag, type or year with more posts than this opens on a first page; the filtered feed holds the older ones. */
export const LONG_LIST = 100;

export function pageSize(facets: Facets): number {
	return facets.types.length === 1 && facets.types[0] === 'photo' ? PHOTO_PAGE_SIZE : PAGE_SIZE;
}

const read = new WeakMap<Post[], FacetEntry[]>();

/** Prerendering cuts many lists from the same entries, so read their facets once. */
function facetsOf(entries: Post[]): FacetEntry[] {
	let facets = read.get(entries);
	if (!facets) read.set(entries, (facets = entries.map(entryFacets)));
	return facets;
}

/** The feed's entries a selection shows, newest first as the feed has them. */
export function listMatches(entries: Post[], selection: Partial<Facets>): Post[] {
	const facets = normalizeFacets(selection);
	return entries.filter((_, i) => matchesFacets(facetsOf(entries)[i], facets));
}

/**
 * A list's own switch between everything and what Casey wrote: the selection it narrows, given only
 * when the list holds both, so neither choice leads to an empty page or to the same one.
 */
export function listScope(entries: Post[], selection: Partial<Facets>): Facets | undefined {
	const facets = normalizeFacets(selection);
	let all = 0;
	let own = 0;
	facetsOf(entries).forEach((entry) => {
		if (!matchesFacets(entry, facets)) return;
		all++;
		if (entry.own) own++;
	});
	return own > 0 && own < all ? facets : undefined;
}

/** The pages of a long list, whose older ones are the filtered feed's. */
export interface ListPages {
	facets: Facets;
	totalPages: number;
}

/**
 * What a tag's, type's or year's own page draws: all of a short list, or the first page of a long one.
 * A long one is cut from the feed's entries, as /posts/filter cuts its pages, so page 2 carries straight on.
 */
export function firstPage(posts: Post[], entries: Post[], selection: Partial<Facets>, long = LONG_LIST): { posts: Post[]; pages?: ListPages } {
	if (posts.length <= long) return { posts };
	const facets = normalizeFacets(selection);
	const matches = entries.filter((_, i) => matchesFacets(facetsOf(entries)[i], facets));
	const size = pageSize(facets);
	return { posts: matches.slice(0, size), pages: { facets, totalPages: Math.max(1, Math.ceil(matches.length / size)) } };
}
