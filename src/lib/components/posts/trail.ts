import { page } from '$app/state';
import type { MenuOption, Segment } from '$lib/components/ui';
import type { Facets } from '$lib/posts-filter';
import { findLens, lensOptions } from '$lib/lenses';
import { postsMenuFor } from './posts-menu.svelte';

/** The first segment of every trail in the posts section; its emoji matches the corner navigation. */
export const POSTS_CRUMB: Segment = { label: 'Posts', href: '/posts/', icon: '📡' };

/** Leads from a tag's page to the page of all tags, which opens with the series (Casey, 2026-12-27: one page, named for both). */
export const TAGS_CRUMB: Segment = { label: 'Series and tags', href: '/tags/', icon: '🏷️' };

/** The posts as numbers. */
export const STATS_CRUMB: Segment = { label: 'Stats', href: '/posts/stats/', icon: '📊' };

/** Whose posts the posts answer. */
export const PEOPLE_CRUMB: Segment = { label: 'People', href: '/posts/stats/people', icon: '👥' };

/** The page with every way to follow the posts: email and the feeds. */
export const SUBSCRIBE_CRUMB: Segment = { label: 'Subscribe', href: '/subscribe/', icon: '✉️' };

/**
 * The Posts segment as the menu the page loaded: the feed, then post types, tags and years to combine.
 * `active` marks a plain entry as the page being viewed (`all` or `tags`), and `badge` says which
 * filters are in effect when the trail does not already.
 */
export function postsCrumb(active?: string, badge?: string): Segment {
	// The filtered feed builds its own menu; prerendered pages name their selection and the menu loads after.
	const menu = (page.data.postsMenu as MenuOption[] | undefined) ?? postsMenuFor(page.data.postsMenuSelection as Partial<Facets> | undefined);
	return menu?.length ? { ...POSTS_CRUMB, menu, menuActive: active ?? '', menuBadge: badge } : POSTS_CRUMB;
}

/** The last segment of a lens page's trail: the lens, as a menu of all of them, with how many things it holds where that is known. */
export function lensCrumb(value: string, counted?: Pick<Segment, 'count' | 'countOf'>): Segment {
	const lens = findLens(value);
	return { label: lens?.label ?? value, href: '', icon: lens?.icon, menu: lensOptions(), menuActive: value, current: true, ...counted };
}
