<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { Button, Icon, TimeStrip } from '$lib/components/ui';
	import { agoLabel, type ActivityRow } from '$lib/post-stats';

	interface Props {
		/** Heading of the first column, and the table's name: "Type", "Tag", "Person". */
		label: string;
		rows: ActivityRow[];
		/** Rows link off the site, such as to people's profiles. */
		external?: boolean;
		/** Shows this many rows, and a button for the rest. */
		limit?: number;
		/** Buttons for a row, at the end of its name: they show as the row is pointed at or holds focus. */
		tools?: Snippet<[ActivityRow]>;
		/** Takes the place of a row's name while that row is `editing`. */
		editor?: Snippet<[ActivityRow]>;
		/** The `id` of the row whose name is being edited. */
		editing?: string;
		/** Takes a plain press on a row's name, in place of following its link; a row with parts then has its name to press and its count to open it. */
		onpick?: (row: ActivityRow) => void;
	}

	let { label, rows, external = false, limit, tools, editor, editing, onpick }: Props = $props();

	function press(event: MouseEvent, row: ActivityRow) {
		if (!onpick || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onpick(row);
	}

	/** Rows opened to show their parts, by label. */
	const open = new SvelteSet<string>();
	const toggle = (name: string) => (open.has(name) ? open.delete(name) : open.add(name));
	/** The row last touched: on a phone its buttons show then, and no other row gives up room for them. */
	let touched = $state<string>();
	let all = $state(false);
	const shown = $derived(limit && !all ? rows.slice(0, limit) : rows);
</script>

{#snippet figures(row: ActivityRow)}
	<td role="cell" class="figure">{row.count.toLocaleString('en-US')}</td>
	<td role="cell" class="figure ago">{agoLabel(row.ago)}</td>
	<td role="cell" class="strip"><TimeStrip values={row.months} marks={row.marks} /></td>
{/snippet}

<!--
	Kinds of post, tags or people: how many posts each has, how long since the last, and when they fell.
	A row with `parts` (a person of several accounts) is one line that opens to show each of them.
-->
<!-- The roles are said aloud because a phone lays the rows out as grids, which would otherwise drop the table's meaning. -->
<!-- svelte-ignore a11y_no_redundant_roles -->
<table class="activity" role="table" aria-label={label}>
	<!-- svelte-ignore a11y_no_redundant_roles -->
	<thead role="rowgroup">
		<!-- svelte-ignore a11y_no_redundant_roles -->
		<tr role="row">
			<th scope="col" role="columnheader">{label}</th>
			<th scope="col" role="columnheader" class="figure">Posts</th>
			<th scope="col" role="columnheader" class="figure ago">Ago</th>
			<th scope="col" role="columnheader" class="strip">Over time</th>
		</tr>
	</thead>
	<!-- svelte-ignore a11y_no_redundant_roles -->
	<tbody role="rowgroup">
		{#each shown as row (row.label)}
			{@const parts = row.parts ?? []}
			{@const opened = parts.length > 0 && open.has(row.label)}
			<!-- svelte-ignore a11y_no_redundant_roles -->
			<tr role="row" class:touched={touched === row.label} onpointerdown={(event) => event.pointerType !== 'mouse' && (touched = row.label)}>
				{#if editor && editing !== undefined && row.id === editing}
				<th scope="row" role="rowheader" class="editing">{@render editor(row)}</th>
				{:else}
				<th scope="row" role="rowheader" class:tooled={!!tools} class:split={!!onpick && parts.length > 0}>
					{#if row.icon}<span class="icon" aria-hidden="true">{row.icon}</span>{/if}
					{#if parts.length}
						{#if onpick}<button type="button" class="pick" onclick={() => onpick(row)}>{row.label}</button>{/if}
						<button type="button" class="opener" aria-expanded={opened} aria-label={onpick ? `${row.label}, ${parts.length} parts` : undefined} onclick={() => toggle(row.label)}>
							{#if !onpick}<span class="name">{row.label}</span>{/if}
							<span class="parts-count">{parts.length}</span>
							<span class="mark" aria-hidden="true"><Icon name="chevron" size={12} /></span>
						</button>
					{:else if row.href}<a href={row.href} rel={external ? 'noopener' : undefined} onclick={(event) => press(event, row)}>{row.label}</a>{:else if onpick}<button type="button" class="pick" onclick={() => onpick(row)}>{row.label}</button>{:else}{row.label}{/if}
					{#if tools}<span class="tools">{@render tools(row)}</span>{/if}
				</th>
				{/if}
				{@render figures(row)}
			</tr>
			{#if opened}
				{#each parts as part (part.label)}
					<!-- svelte-ignore a11y_no_redundant_roles -->
					<tr role="row" class="part">
						<th scope="row" role="rowheader">{#if part.href}<a href={part.href} rel={external ? 'noopener' : undefined} onclick={(event) => press(event, part)}>{part.label}</a>{:else}{part.label}{/if}</th>
						{@render figures(part)}
					</tr>
				{/each}
			{/if}
		{/each}
	</tbody>
</table>
{#if limit && rows.length > limit}
	<div class="more"><Button variant="quiet" size="sm" pressed={all} onclick={() => (all = !all)}>{all ? 'Show fewer' : `Show all ${rows.length.toLocaleString('en-US')}`}</Button></div>
{/if}

<style>
	.activity {
		width: 100%;
		border-collapse: collapse;
		table-layout: fixed;
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	th,
	td {
		padding: var(--space-1) var(--space-3) var(--space-1) 0;
		font-weight: var(--fw-regular);
		text-align: start;
		vertical-align: middle;
	}

	thead th {
		padding-bottom: var(--space-2);
		color: var(--text-muted);
	}

	tbody th {
		overflow: hidden;
		color: var(--text-secondary);
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	/* A row with buttons: the name gives way to them, and they wait out of sight until the row is pointed at or holds focus. */
	tbody th.tooled {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	th.tooled > a,
	th.tooled > .opener {
		min-width: 0;
		overflow: hidden;
		text-overflow: ellipsis;
	}

	/* No room is kept for buttons that aren't showing, so names have the whole column; they can still be reached by keyboard. */
	.tools {
		display: inline-flex;
		flex: none;
		gap: var(--space-1);
		max-width: 0;
		overflow: hidden;
		/* The buttons are taller than a line: they overhang it, so a table with them is no taller than one without. */
		margin-block: calc(var(--space-2) * -1);
		opacity: 0;
		transition: opacity var(--duration) var(--ease);
	}

	.tools:focus-within,
	tr.touched .tools {
		max-width: none;
		overflow: visible;
		opacity: 1;
	}

	@media (hover: hover) {
		tr:hover .tools {
			max-width: none;
			overflow: visible;
			opacity: 1;
		}
	}

	tbody th.editing {
		overflow: visible;
	}

	.icon {
		display: inline-block;
		width: 1.5em;
	}

	a {
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		color: var(--text-primary);
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.opener {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		max-width: 100%;
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		cursor: pointer;
	}

	/* A name to press and a count to open: the name gives way, the count always shows. */
	tbody th.split {
		display: flex;
		align-items: center;
	}

	th.split > .opener {
		flex: none;
	}

	.pick {
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		margin-inline-end: var(--space-2);
		padding: 0;
		border: 0;
		background: none;
		color: inherit;
		font: inherit;
		text-align: start;
		text-overflow: ellipsis;
		cursor: pointer;
	}

	.pick:hover {
		color: var(--text-primary);
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.opener:hover .name {
		color: var(--text-primary);
	}

	.name {
		overflow: hidden;
		text-overflow: ellipsis;
	}

	.parts-count {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.mark {
		display: inline-flex;
		color: var(--text-muted);
		rotate: -90deg;
		transition: rotate var(--duration) var(--ease);
	}

	.opener[aria-expanded='true'] .mark {
		rotate: 0deg;
	}

	.part th {
		padding-inline-start: var(--space-5);
		color: var(--text-muted);
	}

	.part td.figure {
		color: var(--text-secondary);
	}

	.more {
		margin-top: var(--space-3);
	}

	.figure {
		width: 3.5rem;
		font-variant-numeric: tabular-nums;
		text-align: end;
	}

	td.figure {
		color: var(--text-primary);
	}

	td.ago {
		color: var(--text-muted);
	}

	.strip {
		width: 32%;
		padding-inline-end: 0;
	}

	/* A phone: the name has the row to itself beside the figures, and the months get the full width under it. */
	@media (max-width: 640px) {
		.activity,
		thead,
		tbody {
			display: block;
		}

		tr {
			display: grid;
			grid-template-columns: minmax(0, 1fr) 3.5rem 3.5rem;
			align-items: center;
		}

		.figure {
			width: auto;
		}

		td.ago {
			padding-inline-end: 0;
		}

		/* A name being changed takes the whole line, its figures falling under it. */
		tbody th.editing {
			grid-column: 1 / -1;
		}

		.figure:not(.ago) {
			grid-column: 2;
		}

		.ago {
			grid-column: 3;
		}

		thead .strip {
			display: none;
		}

		thead th.ago {
			padding-inline-end: 0;
		}

		td.strip {
			grid-column: 1 / -1;
			width: auto;
			padding-top: 0;
			padding-bottom: var(--space-3);
		}
	}
</style>
