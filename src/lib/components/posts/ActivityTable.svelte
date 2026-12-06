<script lang="ts">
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
	}

	let { label, rows, external = false, limit }: Props = $props();

	/** Rows opened to show their parts, by label. */
	const open = new SvelteSet<string>();
	const toggle = (name: string) => (open.has(name) ? open.delete(name) : open.add(name));
	let all = $state(false);
	const shown = $derived(limit && !all ? rows.slice(0, limit) : rows);
</script>

{#snippet figures(row: ActivityRow)}
	<td class="figure">{row.count.toLocaleString('en-US')}</td>
	<td class="figure ago">{agoLabel(row.ago)}</td>
	<td class="strip"><TimeStrip values={row.months} marks={row.marks} /></td>
{/snippet}

<!--
	Kinds of post, tags or people: how many posts each has, how long since the last, and when they fell.
	A row with `parts` (a person of several accounts) is one line that opens to show each of them.
-->
<table class="activity" aria-label={label}>
	<thead>
		<tr>
			<th scope="col">{label}</th>
			<th scope="col" class="figure">Posts</th>
			<th scope="col" class="figure">Ago</th>
			<th scope="col" class="strip">Over time</th>
		</tr>
	</thead>
	<tbody>
		{#each shown as row (row.label)}
			{@const parts = row.parts ?? []}
			{@const opened = parts.length > 0 && open.has(row.label)}
			<tr>
				<th scope="row">
					{#if row.icon}<span class="icon" aria-hidden="true">{row.icon}</span>{/if}
					{#if parts.length}
						<button type="button" class="opener" aria-expanded={opened} onclick={() => toggle(row.label)}>
							<span class="name">{row.label}</span>
							<span class="parts-count">{parts.length}</span>
							<span class="mark" aria-hidden="true"><Icon name="chevron" size={12} /></span>
						</button>
					{:else if row.href}<a href={row.href} rel={external ? 'noopener' : undefined}>{row.label}</a>{:else}{row.label}{/if}
				</th>
				{@render figures(row)}
			</tr>
			{#if opened}
				{#each parts as part (part.label)}
					<tr class="part">
						<th scope="row">{#if part.href}<a href={part.href} rel={external ? 'noopener' : undefined}>{part.label}</a>{:else}{part.label}{/if}</th>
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
</style>
