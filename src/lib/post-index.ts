import { COMPOSER_KINDS, type ComposerKind } from './composer-kinds';
import type { IconName } from './components/ui/Icon.svelte';
import { POST_TYPE_PLURALS } from './posts-types';

/**
 * One line of a concise list of posts or drafts (`posts/PostIndex`): /posts lists every post this
 * way, /posts/edit/ and the composer's Drafts menu every draft, wherever it is kept.
 */
export interface IndexItem {
	/** Unique in its list. */
	key: string;
	href: string;
	/** The post type, singular: note, article, like… */
	kind: string;
	title: string;
	/** ISO date or time; empty when not known. */
	date: string;
	/** A short word on where it is, such as "Pull request #25". */
	note?: string;
	/** Lower-case tags, which the search also matches (`#tag`). */
	tags?: string[];
	/** A composer draft's id, which it is deleted by. */
	draftId?: string;
}

/** The icon a post type is shown with; types the composer doesn't write get a note's. */
export function kindIcon(kind: string): IconName {
	return (COMPOSER_KINDS[kind as ComposerKind]?.icon ?? 'note') as IconName;
}

/** A type's name as a filter label, plural: Notes, Likes. */
export function kindLabel(kind: string, count = 2): string {
	const label = COMPOSER_KINDS[kind as ComposerKind]?.label ?? kind.charAt(0).toUpperCase() + kind.slice(1);
	return count === 1 ? label : /y$/.test(label) ? `${label.slice(0, -1)}ies` : `${label}s`;
}

const fold = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase();

/**
 * The items a search and a choice of types keep, in the order given. Every word of the search has
 * to be in the title, the note or a tag; `#word` matches tags alone.
 */
export function filterIndex(items: readonly IndexItem[], query: string, kinds: readonly string[] = []): IndexItem[] {
	const words = fold(query).split(/\s+/).filter(Boolean);
	const types = new Set(kinds);
	return items.filter((item) => {
		if (types.size && !types.has(item.kind)) return false;
		if (!words.length) return true;
		const text = fold(`${item.title} ${item.note ?? ''} ${item.date.slice(0, 10)}`);
		const tags = (item.tags ?? []).map(fold);
		return words.every((word) => word.startsWith('#') ? tags.some((tag) => tag.startsWith(word.slice(1))) : text.includes(word) || tags.some((tag) => tag.startsWith(word)));
	});
}

/** The orders a drafts list can be put in; `edited` is the order lists come in. */
export const INDEX_ORDERS = [
	{ value: 'edited', label: 'Last edited', short: 'Edited', icon: 'history' },
	{ value: 'oldest', label: 'Oldest edit first', short: 'Oldest', icon: 'history' },
	{ value: 'title', label: 'Title', short: 'Title', icon: 'type' },
	{ value: 'kind', label: 'Type', short: 'Type', icon: 'layers' }
] as const;
export type IndexOrder = (typeof INDEX_ORDERS)[number]['value'];
export const isIndexOrder = (value: unknown): value is IndexOrder => INDEX_ORDERS.some((order) => order.value === value);

const ORDER_KEY = 'drafts-order';
/** The order last chosen for a drafts list, kept in this browser. */
export function keptOrder(): IndexOrder {
	try { const kept = globalThis.localStorage?.getItem(ORDER_KEY); return isIndexOrder(kept) ? kept : 'edited'; } catch { return 'edited'; }
}
export function keepOrder(order: IndexOrder) {
	try { if (order === 'edited') globalThis.localStorage?.removeItem(ORDER_KEY); else globalThis.localStorage?.setItem(ORDER_KEY, order); } catch { /* Private browsing: not kept. */ }
}

const byTitle = new Intl.Collator('en', { sensitivity: 'base', numeric: true });

/**
 * The items in another order: last edited (as given), oldest edit first, by title, or by type
 * (then last edited). Items with no date stay last in either date order.
 */
export function sortIndex(items: readonly IndexItem[], order: IndexOrder): IndexItem[] {
	const list = [...items];
	if (order === 'oldest') return list.sort((a, b) => !a.date === !b.date ? a.date.localeCompare(b.date) : a.date ? -1 : 1);
	if (order === 'title') return list.sort((a, b) => byTitle.compare(a.title, b.title));
	if (order === 'kind') return list.sort((a, b) => kindLabel(a.kind).localeCompare(kindLabel(b.kind)));
	return list;
}

/** How many items of each type, most first. */
export function kindCounts(items: readonly IndexItem[]): [string, number][] {
	const counts = new Map<string, number>();
	for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
	return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** The items under one heading each per year, newest first as given; items with no date go first, unheaded. */
export function byYear(items: readonly IndexItem[]): { year: string; items: IndexItem[] }[] {
	const groups: { year: string; items: IndexItem[] }[] = [];
	for (const item of items) {
		const year = item.date.slice(0, 4);
		const last = groups.at(-1);
		if (last && last.year === year) last.items.push(item);
		else groups.push({ year, items: [item] });
	}
	return groups;
}

/** A draft saved by the composer (or Quill, Otso) in the private drafts repository. */
export interface ComposerDraftSummary { id: string; kind: string; title: string; updated: string }
/** A post marked draft in the content repository, on the published branch or an open pull request. */
export interface ContentDraftSummary { path: string; folder: string; title: string; date: string; pull?: { number: number; title: string } }

export function composerDraftItem(draft: ComposerDraftSummary): IndexItem {
	return { key: `composer:${draft.id}`, href: `/new/${draft.kind}/?draft=${encodeURIComponent(draft.id)}`, kind: draft.kind, title: draft.title, date: draft.updated, draftId: draft.id };
}

const SINGULAR: Record<string, string> = Object.fromEntries(Object.entries(POST_TYPE_PLURALS).map(([type, folder]) => [folder, type]));

export function contentDraftItem(draft: ContentDraftSummary): IndexItem {
	return {
		key: `content:${draft.path}`, href: `${draft.path}edit/${draft.pull ? `?pr=${draft.pull.number}` : ''}`, kind: SINGULAR[draft.folder] ?? 'note', title: draft.title, date: draft.date,
		...(draft.pull ? { note: `Pull request #${draft.pull.number}` } : {})
	};
}

/** Drafts from both places as one list, last saved first; drafts with no date last. */
export function mergeDrafts(...lists: IndexItem[][]): IndexItem[] {
	return lists.flat().sort((a, b) => (b.date || '0').localeCompare(a.date || '0'));
}

/** Sample drafts, for trying the drafts list where none can be listed (`?owner=demo` off production). */
export const DEMO_DRAFTS: IndexItem[] = [
	{ key: 'demo:1', href: '#', kind: 'note', title: 'testing 123', date: '2026-12-06T18:25:00-05:00', draftId: 'demo-1' },
	{ key: 'demo:2', href: '#', kind: 'article', title: '2026-12-06 Changelog', date: '2026-12-06T00:30:00-05:00', note: 'Pull request #25' },
	{ key: 'demo:3', href: '#', kind: 'note', title: 'Hi, I’m Casey! I’m an artist, teacher, and technologist based in New York.', date: '2026-12-04T19:00:00-05:00', draftId: 'demo-3' },
	{ key: 'demo:4', href: '#', kind: 'photo', title: 'Otso', date: '2026-11-29T15:26:00-05:00', draftId: 'demo-4' },
	{ key: 'demo:5', href: '#', kind: 'photo', title: 'AI’s impact on academia', date: '2026-11-29T14:05:00-05:00', draftId: 'demo-5' },
	{ key: 'demo:6', href: '#', kind: 'article', title: 'Ftrain 2026', date: '', draftId: 'demo-6' },
	{ key: 'demo:7', href: '#', kind: 'article', title: 'Otso for Remarkable', date: '', draftId: 'demo-7' },
	{ key: 'demo:8', href: '#', kind: 'article', title: 'The only secure computer', date: '', draftId: 'demo-8' }
];

/** The same lines leading to each post's editor (`/2026/12/06/slug/edit/`), for the signed-in owner. */
export function editLinks(items: readonly IndexItem[]): IndexItem[] {
	return items.map((item) => ({ ...item, href: `${item.href.replace(/\/?$/, '/')}edit/` }));
}
