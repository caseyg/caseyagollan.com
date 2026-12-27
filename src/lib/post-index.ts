import { COMPOSER_KINDS, type ComposerKind } from './composer-kinds';
import type { IconName } from './components/ui/Icon.svelte';
import { POST_TYPE_PLURALS } from './posts-types';
import { sortedPlaces, type Place } from './draft-order';
import { draftRef, sameRef } from './tag-outline';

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
	/** Tags, which the search (`#tag`) and the tag filter match whatever their case. */
	tags?: string[];
	/** A composer draft's id, which it is deleted by. */
	draftId?: string;
	/** Where a drafts-hub draft stands in Casey's own order (`src/lib/draft-order.ts`); only those can be moved in it. */
	position?: number;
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
 * The items a search, a choice of types and a choice of tags keep, in the order given. Every word
 * of the search has to be in the title, the note or a tag; `#word` matches tags alone; an item
 * needs every tag picked.
 */
export function filterIndex(items: readonly IndexItem[], query: string, kinds: readonly string[] = [], picked: readonly string[] = []): IndexItem[] {
	const words = fold(query).split(/\s+/).filter(Boolean);
	const types = new Set(kinds);
	return items.filter((item) => {
		if (types.size && !types.has(item.kind)) return false;
		if (!hasTags(item, picked)) return false;
		if (!words.length) return true;
		const text = fold(`${item.title} ${item.note ?? ''} ${item.date.slice(0, 10)}`);
		const tags = (item.tags ?? []).map(fold);
		return words.every((word) => word.startsWith('#') ? tags.some((tag) => tag.startsWith(word.slice(1))) : text.includes(word) || tags.some((tag) => tag.startsWith(word)));
	});
}

/** Whether an item has every one of the tags picked, in any case. */
export function hasTags(item: IndexItem, picked: readonly string[]): boolean {
	if (!picked.length) return true;
	const own = new Set((item.tags ?? []).map(fold));
	return picked.every((tag) => own.has(fold(tag)));
}

/** Every tag the items have, once each in the case it first came in, most used first: the tag filter's chips. */
export function tagCounts(items: readonly IndexItem[]): [string, number][] {
	const counts = new Map<string, { name: string; count: number }>();
	for (const item of items) for (const tag of new Set(item.tags ?? [])) {
		const key = fold(tag);
		if (!key || /^https?:/.test(key)) continue;
		const found = counts.get(key);
		if (found) found.count++;
		else counts.set(key, { name: tag, count: 1 });
	}
	return [...counts.entries()].sort((a, b) => b[1].count - a[1].count || a[0].localeCompare(b[0])).map(([, { name, count }]) => [name, count]);
}

/** The tags picked that some item still has: a tag gone everywhere no longer hides anything. */
export function activeTags(picked: readonly string[], items: readonly IndexItem[]): string[] {
	const known = new Set(tagCounts(items).map(([tag]) => fold(tag)));
	return picked.filter((tag) => known.has(fold(tag)));
}

/** The orders a drafts list can be put in; `edited` is the order lists come in. */
export const INDEX_ORDERS = [
	{ value: 'edited', label: 'Last edited', short: 'Edited', icon: 'history' },
	{ value: 'oldest', label: 'Oldest edit first', short: 'Oldest', icon: 'history' },
	{ value: 'title', label: 'Title', short: 'Title', icon: 'type' },
	{ value: 'kind', label: 'Type', short: 'Type', icon: 'layers' },
	{ value: 'own', label: 'Your own order', short: 'Your order', icon: 'list-ordered' }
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
	if (order === 'own') {
		const byKey = new Map(list.map((item) => [placeId(item), item]));
		return sortedPlaces(indexPlaces(list)).map((place) => byKey.get(place.id)!);
	}
	if (order === 'oldest') return list.sort((a, b) => !a.date === !b.date ? a.date.localeCompare(b.date) : a.date ? -1 : 1);
	if (order === 'title') return list.sort((a, b) => byTitle.compare(a.title, b.title));
	if (order === 'kind') return list.sort((a, b) => kindLabel(a.kind).localeCompare(kindLabel(b.kind)));
	return list;
}

/** The id an item goes by in the own order: a draft's id, else its key. */
export const placeId = (item: IndexItem) => item.draftId ?? item.key;

/**
 * Each item's place in the own order: a hub draft's position; anything else (a content
 * repository draft, a file the hub doesn't hold) where it was last saved, as the apps place a
 * draft that has no position yet.
 */
export function indexPlaces(items: readonly IndexItem[]): Place[] {
	return items.map((item) => ({ id: placeId(item), position: item.position ?? (Date.parse(item.date) || 0) }));
}

/** A series as drafts lists group by it: its tag and what is on its outline, in order. */
export interface DraftSeries {
	/** Lower-case tag. */
	key: string;
	name: string;
	/** Outline refs (`src/lib/tag-outline.ts`). */
	refs: string[];
}

/** A line of a list grouped by series. One item is a line in every series it is in, so a line has a key of its own. */
export interface IndexLine { key: string; item: IndexItem }
export interface SeriesGroup { key: string; name: string; lines: IndexLine[] }

/** What an outline calls a draft: a composer draft by its id, one in the content repository by its address. */
const itemRef = (item: IndexItem) => sameRef(item.draftId ? draftRef(item.draftId) : item.key.replace(/^content:/, '')).toLowerCase();

/** The items under the series they are in, each in its outline's order, and the rest in the order given. A series with none of them is left out. */
export function groupBySeries(items: readonly IndexItem[], series: readonly DraftSeries[]): { groups: SeriesGroup[]; rest: IndexLine[] } {
	const byRef = new Map(items.map((item) => [itemRef(item), item]));
	const placed = new Set<string>();
	const groups = series.flatMap(({ key, name, refs }) => {
		const lines = refs.flatMap((ref) => {
			const item = byRef.get(sameRef(ref).toLowerCase());
			if (!item) return [];
			placed.add(item.key);
			return [{ key: `${key} ${item.key}`, item }];
		});
		return lines.length ? [{ key, name, lines }] : [];
	});
	return { groups, rest: items.filter((item) => !placed.has(item.key)).map((item) => ({ key: item.key, item })) };
}

/** The series once `from` is added to `into`, now `as`: one line stands for both, where `into` was, else where `from` was. `from` stays when it couldn't be deleted (`kept`). */
export function combineInSeries(series: readonly DraftSeries[], { into, from, as, kept }: { into: IndexItem; from: IndexItem; as: IndexItem; kept?: boolean }): DraftSeries[] {
	const is = (ref: string, item: IndexItem) => sameRef(ref).toLowerCase() === itemRef(item);
	return series.map((one) => {
		const there = one.refs.some((ref) => is(ref, into));
		return { ...one, refs: one.refs.flatMap((ref) => is(ref, into) ? [draftRef(as.draftId!)] : is(ref, from) && !kept ? (there ? [] : [draftRef(as.draftId!)]) : [ref]) };
	});
}

/** How many items of each type, most first. */
export function kindCounts(items: readonly IndexItem[]): [string, number][] {
	const counts = new Map<string, number>();
	for (const item of items) counts.set(item.kind, (counts.get(item.kind) ?? 0) + 1);
	return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** A draft saved by the composer (or Quill, Otso) in the private drafts repository or on the drafts hub. */
export interface ComposerDraftSummary { id: string; kind: string; title: string; updated: string; tags?: string[]; position?: number }
/** A post marked draft in the content repository, on the published branch or an open pull request. */
export interface ContentDraftSummary { path: string; folder: string; title: string; date: string; pull?: { number: number; title: string } }

export function composerDraftItem(draft: ComposerDraftSummary): IndexItem {
	return {
		key: `composer:${draft.id}`, href: `/new/${draft.kind}/?draft=${encodeURIComponent(draft.id)}`, kind: draft.kind, title: draft.title, date: draft.updated, draftId: draft.id,
		...(draft.tags?.length ? { tags: draft.tags } : {}), ...(typeof draft.position === 'number' ? { position: draft.position } : {})
	};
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
	{ key: 'demo:1', href: '#', kind: 'note', title: 'testing 123', date: '2026-12-06T18:25:00-05:00', draftId: 'demo-1', position: Date.parse('2026-12-06T18:25:00-05:00') },
	{ key: 'demo:2', href: '#', kind: 'article', title: '2026-12-06 Changelog', date: '2026-12-06T00:30:00-05:00', note: 'Pull request #25' },
	{ key: 'demo:3', href: '#', kind: 'note', title: 'Hi, I’m Casey! I’m an artist, teacher, and technologist based in New York.', date: '2026-12-04T19:00:00-05:00', draftId: 'demo-3', tags: ['about'], position: Date.parse('2026-12-04T19:00:00-05:00') },
	{ key: 'demo:4', href: '#', kind: 'photo', title: 'Otso', date: '2026-11-29T15:26:00-05:00', draftId: 'demo-4', tags: ['Otso', 'apps'], position: Date.parse('2026-11-29T15:26:00-05:00') },
	{ key: 'demo:5', href: '#', kind: 'photo', title: 'AI’s impact on academia', date: '2026-11-29T14:05:00-05:00', draftId: 'demo-5', tags: ['ai', 'teaching'], position: Date.parse('2026-11-29T14:05:00-05:00') },
	{ key: 'demo:6', href: '#', kind: 'article', title: 'Ftrain 2026', date: '', draftId: 'demo-6', tags: ['writing'], position: Date.parse('2026-11-20T12:00:00-05:00') },
	{ key: 'demo:7', href: '#', kind: 'article', title: 'Otso for Remarkable', date: '', draftId: 'demo-7', tags: ['otso', 'apps', 'writing'], position: Date.parse('2026-11-10T12:00:00-05:00') },
	{ key: 'demo:8', href: '#', kind: 'article', title: 'The only secure computer', date: '', draftId: 'demo-8', tags: ['ai'], position: Date.parse('2026-11-01T12:00:00-05:00') }
];

/** Sample series over the sample drafts; one draft is in both. */
export const DEMO_SERIES: DraftSeries[] = [
	{ key: 'ai', name: 'ai', refs: ['draft:demo-8', 'draft:demo-5'] },
	{ key: 'e-ink', name: 'e-ink', refs: ['draft:demo-7', 'draft:demo-8', 'draft:demo-6'] }
];

/** The same lines leading to each post's editor (`/2026/12/06/slug/edit/`), for the signed-in owner. */
export function editLinks(items: readonly IndexItem[]): IndexItem[] {
	return items.map((item) => ({ ...item, href: `${item.href.replace(/\/?$/, '/')}edit/` }));
}
