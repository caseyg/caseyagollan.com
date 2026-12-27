import { browser } from '$app/environment';
import { facetMenu, type Facets, type PostType } from '$lib/posts-filter';
import type { MenuOption } from '$lib/components/ui';

/** The prerendered feed index the filtered feed also reads: each entry's types, tags and year. */
const INDEX_URL = '/posts/feed-data/index.json';
interface MenuIndex {
	entries: PostType[][];
	tags: string[][];
	years: string[];
	own?: number[];
	tagNames: Record<string, string>;
	hiddenTags?: string[];
	seriesTags?: string[];
}

/**
 * Pages send only what they stand for (`postsMenuSelection`), and the Posts menu with its counts is
 * built here from one shared file. Baking the counts into every page meant one new post rewrote
 * thousands of prerendered pages, and the deploy re-uploaded them all.
 */
let index = $state<MenuIndex | undefined>();
let requested = false;
/** The index couldn't be read, so the segment goes back to a plain link. */
let failed = $state(false);

/** What the menu holds until its counts arrive, so the trail has its arrow from the first moment and nothing beside it moves. */
const STARTER: MenuOption[] = [{ value: 'all', label: 'All posts', href: '/posts/', icon: '📡' }];

function load() {
	if (!browser || requested) return;
	requested = true;
	fetch(INDEX_URL)
		.then((response) => (response.ok ? (response.json() as Promise<MenuIndex>) : undefined))
		.then((data) => {
			if (data) index = data;
			else failed = true;
		})
		.catch(() => (failed = true));
}

/** The Posts menu for a page's selection: only its first entry until the index has loaded and on the server; undefined for a page without one. */
export function postsMenuFor(selection: Partial<Facets> | undefined): MenuOption[] | undefined {
	if (!selection) return undefined;
	load();
	if (!index) return failed ? undefined : STARTER;
	const { entries, tags, years, own, tagNames, hiddenTags, seriesTags } = index;
	return facetMenu(entries.map((types, i) => ({ types, tags: tags[i], year: years[i], own: !!own?.[i] })), tagNames, selection, hiddenTags, seriesTags);
}
