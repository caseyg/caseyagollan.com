import { MEDIA_ICONS, MEDIA_KINDS, MEDIA_LABELS, mediaHref } from './media-gallery';
import type { MenuOption } from './components/ui/SelectMenu.svelte';

/**
 * Lenses: pages that gather one thing out of every post, whatever its type (Casey, 2026-12-27).
 * The Posts menu's Lenses group, the menu in each lens page's trail and the sitemap all read this
 * list, so a new lens is one line here and its page.
 */
export interface Lens {
	value: string;
	label: string;
	/** An emoji, or the marks the lens looks for. */
	icon: string;
	href: string;
}

export const LENSES: readonly Lens[] = [
	{ value: 'quotes', label: 'Quotes', icon: '“”', href: '/posts/quotes/' },
	{ value: 'questions', label: 'Questions', icon: '?', href: '/posts/questions/' },
	{ value: 'parentheticals', label: 'Parentheticals', icon: '()', href: '/posts/parentheticals/' },
	{ value: 'allcaps', label: 'All caps', icon: 'AA', href: '/posts/allcaps/' },
	{ value: 'scarequotes', label: 'Scarequotes', icon: '““', href: '/posts/scarequotes/' },
	{ value: 'slop', label: 'AI slop and friends', icon: '⚠️', href: '/posts/slop/' },
	...MEDIA_KINDS.map((kind) => ({ value: kind, label: MEDIA_LABELS[kind], icon: MEDIA_ICONS[kind], href: mediaHref(kind) }))
];

export const findLens = (value: string): Lens | undefined => LENSES.find((lens) => lens.value === value);

/** The lenses as entries of a menu, under a heading when `group` names one. */
export const lensOptions = (group?: string): MenuOption[] => LENSES.map((lens) => ({ ...lens, ...(group ? { group } : {}) }));
