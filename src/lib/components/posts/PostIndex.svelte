<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from '../ui/Icon.svelte';
	import TextField from '../ui/TextField.svelte';
	import ToggleChip from '../ui/ToggleChip.svelte';
	import ChoiceMenu from '../ui/ChoiceMenu.svelte';
	import { byYear, filterIndex, INDEX_ORDERS, kindCounts, kindIcon, kindLabel, sortIndex, keepOrder, keptOrder, type IndexItem, type IndexOrder } from '$lib/post-index';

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
		/** Years as headings, each line dated by its day; otherwise each line carries its whole date. */
		years?: boolean;
		/** The line for the page being viewed. */
		current?: string;
		/** A control at the end of a line, such as Delete. */
		action?: Snippet<[IndexItem]>;
		/** Focus the search field when the list is shown, as in a menu. */
		autofocus?: boolean;
		/** Offer a choice of order beside the search field: last edited, oldest, title or type. */
		sortable?: boolean;
		/** The order chosen, remembered in this browser; `edited` keeps the items as given. */
		order?: IndexOrder;
	}

	let { items, label, query = $bindable(''), kinds = $bindable([]), filters = false, years = false, current, action, autofocus = false, sortable = false, order = $bindable('edited') }: Props = $props();

	// The order chosen is kept in this browser, and restored once the page is running.
	let restored = false;
	$effect(() => {
		const chosen = order;
		if (!sortable) return;
		if (!restored) { restored = true; order = keptOrder(); return; }
		keepOrder(chosen);
	});

	const shown = $derived(filterIndex(sortable ? sortIndex(items, order) : items, query, kinds));
	const counts = $derived(filters ? kindCounts(items) : []);
	const groups = $derived(years ? byYear(shown) : [{ year: '', items: shown }]);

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
	per post type. /posts lists every post with it, /posts/edit/ and the composer's Drafts menu the
	drafts. Filtering happens as you type; an empty result is an empty list.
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
	</div>
	<div class="lines" class:full={!years} aria-label={label} role="region">
		{#each groups as group (group.year)}
			<section class:year={years}>
				{#if years && group.year}<h3>{group.year}</h3>{/if}
				<ul>
					{#each group.items as item (item.key)}
						<li class:current={item.key === current}>
							<a href={item.href}>
								<time datetime={item.date || undefined}>{dated(item.date)}</time>
								<Icon name={kindIcon(item.kind)} size={16} />
								<span class="title">{item.title}</span>
								{#if item.note}<span class="note">{item.note}</span>{/if}
							</a>
							{#if action}{@render action(item)}{/if}
						</li>
					{/each}
				</ul>
			</section>
		{/each}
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
	/* Long lists draw only what is on screen. */
	section.year { content-visibility: auto; contain-intrinsic-size: auto 40rem; }
	section + section { margin-top: var(--space-3); }
	h3 { position: sticky; top: 0; z-index: 1; margin: 0; padding: var(--space-1) var(--space-2); background: var(--bg-primary); color: var(--text-muted); font-size: var(--fs-xs); font-weight: var(--fw-medium); font-variant-numeric: tabular-nums; }
	ul { margin: 0; padding: 0; list-style: none; }
	li { display: flex; align-items: center; gap: var(--space-1); border-radius: var(--radius-sm); }
	li.current { background: var(--surface-1); }
	a { display: flex; flex: 1; align-items: baseline; gap: var(--space-2); min-width: 0; padding: var(--space-1) var(--space-2); border-radius: var(--radius-sm); color: inherit; font-size: var(--fs-sm); line-height: var(--lh-snug); text-decoration: none; }
	a:hover { background: var(--surface-2); }
	a :global(svg) { flex: none; align-self: center; color: var(--text-muted); }
	time { flex: none; width: 3.25rem; color: var(--text-muted); font-size: var(--fs-xs); font-variant-numeric: tabular-nums; }
	.full time { width: 6.25rem; }
	@media (max-width: 30rem) { .full time { width: 5.75rem; } }
	.title { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
	.note { flex: none; color: var(--text-muted); font-size: var(--fs-xs); white-space: nowrap; }
</style>
