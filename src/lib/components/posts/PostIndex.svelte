<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../ui/Icon.svelte';
	import TextField from '../ui/TextField.svelte';
	import ToggleChip from '../ui/ToggleChip.svelte';
	import ChoiceMenu from '../ui/ChoiceMenu.svelte';
	import SortableList from '../ui/SortableList.svelte';
	import ScrubbedList from '../ui/ScrubbedList.svelte';
	import type { ListPlace } from '../ui/VirtualList.svelte';
	import { moving } from '$lib/draft-order';
	import { yearRows } from '$lib/year-rows';
	import { activeTags, filterIndex, groupBySeries, indexPlaces, INDEX_ORDERS, kindCounts, kindIcon, kindLabel, placeId, sortIndex, tagCounts, keepOrder, keptOrder, type DraftSeries, type IndexItem, type IndexLine, type IndexOrder } from '$lib/post-index';

	interface Props {
		/** The lines to list, newest first. */
		items: readonly IndexItem[];
		/** Name of the list, for the search field and the list itself. */
		label: string;
		/** Words typed in the search field. */
		query?: string;
		/** Types chosen in the type filter; none chosen shows every type. */
		kinds?: string[];
		/** Show the type filter: one chip per type the items have. */
		filters?: boolean;
		/** Years as headings, each line dated by its day, scrolled with the page and drawn only near the window; otherwise each line carries its whole date. */
		years?: boolean;
		/** The line for the page being viewed. */
		current?: string;
		/** A control at the end of a line, such as Delete. */
		action?: Snippet<[IndexItem]>;
		/** Days (`2022-11-30`), newest first, that a list with `years` is parted at: `divider` is drawn for each before the first line dated earlier. */
		divide?: readonly string[];
		/** The words on the line that parts the list at a day. */
		divider?: Snippet<[string]>;
		/** Focus the search field when the list is shown, as in a menu. */
		autofocus?: boolean;
		/** Offer a choice of order beside the search field: last edited, oldest, title or type. */
		sortable?: boolean;
		/** The order chosen, remembered in this browser; `edited` keeps the items as given. */
		order?: IndexOrder;
		/** Show the tag filter: a chip per tag the items have, most used first. */
		tagFilter?: boolean;
		/** Tags chosen in the tag filter: only items with every one of them are listed. */
		tags?: string[];
		/**
		 * Lets items with a `position` be dragged in "Your own order" by a grip: called with the new
		 * positions a move gives, by draft id (usually one; more when drafts sat too close to fit between).
		 */
		onplace?: (positions: Record<string, number>) => unknown;
		/** The series "Your own order" puts drafts under, each in its outline's order, before the drafts in none. */
		series?: readonly DraftSeries[];
		/** Lets a draft dragged in "Your own order" be dropped onto another composer draft, to combine the two. */
		oncombine?: (from: IndexItem, into: IndexItem) => unknown;
	}

	let { items, label, query = $bindable(''), kinds = $bindable([]), filters = false, years = false, current, action, divide, divider, autofocus = false, sortable = false, order = $bindable('edited'), tagFilter = false, tags = $bindable([]), onplace, oncombine, series = [] }: Props = $props();

	// The order chosen is kept in this browser, and restored once the page is running.
	let restored = false;
	$effect(() => {
		const chosen = order;
		if (!sortable) return;
		if (!restored) { restored = true; order = keptOrder(); return; }
		keepOrder(chosen);
	});

	const picked = $derived(activeTags(tags, items));
	const shown = $derived(filterIndex(sortable ? sortIndex(items, order) : items, query, kinds, picked));
	const counts = $derived(filters ? kindCounts(items) : []);
	const tagged = $derived(tagFilter ? tagCounts(items) : []);
	const lined = $derived(years ? { items: shown, ...yearRows(shown.map((item) => item.date), { head: 39, part: 90, item: () => 27 }, divider ? divide : undefined) } : undefined);

	// Coming back, the reader's place may be in the part of the list that is still to come.
	let list = $state<ScrubbedList>();
	let waiting = $state.raw<ListPlace>();
	export const capture = (): ListPlace | undefined => (scrollY > 0 ? list?.place() : undefined);
	export function restore(place: ListPlace | undefined) {
		waiting = place;
	}
	$effect(() => {
		if (lined && waiting && list?.goTo(waiting)) waiting = undefined;
	});
	// In the own order, lines are dragged by a grip; only drafts the order keeps (on the drafts hub) can move.
	const arranging = $derived(sortable && order === 'own' && !!onplace && !years);
	// In the own order, drafts in a series stand under its name, in the order of its outline; only the others are Casey's to drag up and down here.
	const grouped = $derived(sortable && order === 'own' && !years ? groupBySeries(shown, series) : { groups: [], rest: shown.map((item) => ({ key: item.key, item })) });
	const headKey = (key: string) => `# ${key}`;
	const heads = $derived(new Map<string, { name: string; href?: string }>([
		...grouped.groups.map((group) => [headKey(group.key), { name: group.name, href: `/tags/${encodeURIComponent(group.key)}/` }] as const),
		...(grouped.groups.length && grouped.rest.length ? [[headKey(''), { name: 'No series' }] as const] : [])
	]));
	const seriesRows = $derived(grouped.groups.flatMap((group) => [headKey(group.key), ...group.lines.map((line) => line.key)]));
	const top = $derived(heads.has(headKey('')) ? [...seriesRows, headKey('')] : seriesRows);
	const lines = $derived<IndexLine[]>([...grouped.groups.flatMap((group) => group.lines), ...grouped.rest]);
	const rowKeys = $derived([...top, ...grouped.rest.map((line) => line.key)]);
	const byKey = $derived(new Map(lines.map((line) => [line.key, line.item])));
	// A draft in a series can still be dropped onto another; a draft with no place of its own can't move among the rest.
	const locked = $derived([...grouped.groups.flatMap((group) => group.lines).filter((line) => !line.item.draftId), ...grouped.rest.filter((line) => line.item.position === undefined)].map((line) => line.key));

	/** A line was dropped among the lines shown: place it between its new neighbours, which a search or filter may have left others between. */
	function dropped(next: string[], key: string) {
		const item = byKey.get(key);
		if (!item || item.position === undefined) return;
		const at = next.indexOf(key);
		const above = byKey.get(next[at - 1] ?? ''), below = byKey.get(next[at + 1] ?? '');
		const movable = new Set(items.filter((one) => one.position !== undefined).map(placeId));
		const changes = moving(placeId(item), above && placeId(above), below && placeId(below), indexPlaces(items));
		const kept = Object.fromEntries(Object.entries(changes).filter(([id]) => movable.has(id)));
		if (Object.keys(kept).length) onplace?.(kept);
	}
	const combinable = (key: string, onto: string) => {
		const from = byKey.get(key), into = byKey.get(onto);
		return !!from?.draftId && !!into?.draftId && from.draftId !== into.draftId;
	};
	function combined(key: string, onto: string) {
		const from = byKey.get(key), into = byKey.get(onto);
		if (from && into) oncombine?.(from, into);
	}
	function pickTag(tag: string, on: boolean) {
		const fold = (one: string) => one.toLowerCase();
		const rest = picked.filter((one) => fold(one) !== fold(tag));
		tags = on ? [...rest, tag] : rest;
	}

	const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
	const FULL = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
	function dated(date: string): string {
		if (!/^\d{4}-\d{2}-\d{2}/.test(date)) return '';
		const day = new Date(`${date.slice(0, 10)}T12:00:00Z`);
		return (years ? DAY : FULL).format(day);
	}
	function toggle(kind: string) {
		kinds = kinds.includes(kind) ? kinds.filter((chosen) => chosen !== kind) : [...kinds, kind];
	}
</script>

<!--
	A concise list of posts or drafts: a line each, a search field over it, and optionally a chip
	per post type and per tag. /posts lists every post with it, /posts/edit/ and the composer's Drafts
	menu the drafts. Filtering happens as you type; an empty result is an empty list. In "Your own
	order" with `onplace`, each line has a grip to drag it (or Space to pick it up), as in the Otso apps,
	and with `oncombine` a draft can be dropped onto another. Drafts in a `series` stand under its name there.
-->
<div class="post-index">
	<div class="tools">
		<!-- svelte-ignore a11y_autofocus -->
		<div class="search">
			<TextField label="Search {label.toLowerCase()}" hideLabel type="search" placeholder="Search" bind:value={query} {autofocus} autocomplete="off" />
			{#if sortable}<ChoiceMenu label="Order of {label.toLowerCase()}" choices={[...INDEX_ORDERS]} bind:value={order} text />{/if}
		</div>
		{#if filters && counts.length > 1}
			<div class="kinds" role="group" aria-label="Types">
				{#each counts as [kind, count] (kind)}
					<ToggleChip bind:pressed={() => kinds.includes(kind), (on) => { if (on !== kinds.includes(kind)) toggle(kind); }}><Icon name={kindIcon(kind)} size={14} />{kindLabel(kind, count)}<span class="count">{count}</span></ToggleChip>
				{/each}
			</div>
		{/if}
		{#if tagged.length}
			<div class="kinds" role="group" aria-label="Tags">
				{#each tagged as [tag, count] (tag.toLowerCase())}
					<ToggleChip bind:pressed={() => picked.some((one) => one.toLowerCase() === tag.toLowerCase()), (on) => pickTag(tag, on)}><Icon name="hash" size={14} />{tag}<span class="count">{count}</span></ToggleChip>
				{/each}
			</div>
		{/if}
	</div>
	{#snippet line(item: IndexItem)}
		<a href={item.href}>
			<time datetime={item.date || undefined}>{dated(item.date)}</time>
			<Icon name={kindIcon(item.kind)} size={16} />
			<span class="title">{item.title}</span>
			{#if item.note}<span class="note">{item.note}</span>{/if}
		</a>
		{#if action}{@render action(item)}{/if}
	{/snippet}
	{#snippet heading(key: string)}
		{@const head = heads.get(key)}
		{#if head}<h3 class="series">{#if head.href}<a href={head.href}>{head.name}</a>{:else}{head.name}{/if}</h3>{/if}
	{/snippet}
	<div class="lines" class:full={!years} class:arranging aria-label={label} role="region">
		{#if arranging}
			<SortableList {label} order={rowKeys} {locked} headings={[...heads.keys()]} fixedTop={top.length} name={(key) => byKey.get(key)?.title} onorder={dropped} oncombine={oncombine && combined} {combinable}>
				{#snippet item(key)}{@const one = byKey.get(key)}{#if one}<div class="line" class:current={one.key === current}>{@render line(one)}</div>{:else}{@render heading(key)}{/if}{/snippet}
			</SortableList>
		{:else if lined}
			<!-- Searched or filtered, it is another list, from its top. The one it takes the place of keeps its own rows until it is gone. -->
			{#each [lined] as { items, rows, sizes, heads, months } (rows)}
				<ScrubbedList bind:this={list} {sizes} {heads} {months} start={Math.min(rows.length, 120)}>
					{#snippet row(i)}
						{@const { year, item, parts } = rows[i]}
						{#if year}<h3>{year}</h3>{:else if parts}<div class="divider"><p>{@render divider?.(parts)}</p></div>{:else}<div class="line" class:current={items[item].key === current}>{@render line(items[item])}</div>{/if}
					{/snippet}
				</ScrubbedList>
			{/each}
		{:else}
			<ul>
				{#each rowKeys as key (key)}
					{@const item = byKey.get(key)}
					{#if item}<li class:current={item.key === current}>{@render line(item)}</li>{:else}<li>{@render heading(key)}</li>{/if}
				{/each}
			</ul>
		{/if}
	</div>
</div>

<style>
	.post-index { display: flex; flex-direction: column; gap: var(--space-3); min-width: 0; }
	.tools { display: flex; flex-direction: column; gap: var(--space-2); }
	.search { display: flex; align-items: center; gap: var(--space-2); }
	.search > :global(:first-child) { flex: 1; min-width: 0; }
	.kinds { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.kinds :global(.toggle-chip) { display: inline-flex; align-items: center; gap: var(--space-1); }
	.count { color: var(--text-muted); font-variant-numeric: tabular-nums; }
	h3 { position: sticky; top: var(--sticky-top, 0px); z-index: 1; margin: var(--space-3) 0 0; padding: var(--space-1) var(--space-2); background: var(--bg-primary); color: var(--text-muted); font-size: var(--fs-xs); font-weight: var(--fw-medium); font-variant-numeric: tabular-nums; }
	h3.series { position: static; }
	h3.series a { color: inherit; text-decoration: none; }
	h3.series a:hover { text-decoration: underline; text-underline-offset: var(--underline-offset); }
	ul { margin: 0; padding: 0; list-style: none; }
	li, .line { display: flex; align-items: center; gap: var(--space-1); border-radius: var(--radius-sm); }
	.line { flex: 1; min-width: 0; }
	li.current, .line.current { background: var(--surface-1); }
	.divider { display: flex; align-items: center; gap: var(--space-2); margin: var(--space-4) 0; padding: 0 var(--space-2); }
	.divider::before, .divider::after { flex: 1; min-width: var(--space-3); border-top: 1px solid var(--border); content: ''; }
	.divider p { max-width: 24rem; margin: 0; color: var(--text-muted); font-size: var(--fs-xs); line-height: var(--lh-snug); text-align: center; text-wrap: balance; }
	.divider p :global(a) { color: inherit; text-underline-offset: var(--underline-offset); }
	li > a, .line > a { display: flex; flex: 1; align-items: baseline; gap: var(--space-2); min-width: 0; padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: inherit; font-size: var(--fs-sm); line-height: var(--lh-snug); text-decoration: none; }
	li > a:hover, .line > a:hover { background: var(--surface-2); }
	a :global(svg) { flex: none; align-self: center; color: var(--text-muted); }
	a > time { flex: none; width: 3.25rem; color: var(--text-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	.full time { width: 6.25rem; }
	@media (max-width: 30rem) { .full time { width: 5.75rem; } }
	.title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.note { flex: none; max-width: 45%; overflow: hidden; text-overflow: ellipsis; color: var(--text-muted); font-size: var(--fs-xs); white-space: nowrap; }
</style>
