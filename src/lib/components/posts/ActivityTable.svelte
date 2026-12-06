<script lang="ts">
	import { TimeStrip } from '$lib/components/ui';
	import { agoLabel, type ActivityRow } from '$lib/post-stats';

	interface Props {
		/** Heading of the first column, and the table's name: "Type", "Tag", "Person". */
		label: string;
		rows: ActivityRow[];
		/** Rows link off the site, such as to people's profiles. */
		external?: boolean;
	}

	let { label, rows, external = false }: Props = $props();
</script>

<!-- Kinds of post, tags or people: how many posts each has, how long since the last, and when they fell. -->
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
		{#each rows as row (row.label)}
			<tr>
				<th scope="row">
					{#if row.icon}<span class="icon" aria-hidden="true">{row.icon}</span>{/if}
					{#if row.href}<a href={row.href} rel={external ? 'noopener' : undefined}>{row.label}</a>{:else}{row.label}{/if}
				</th>
				<td class="figure">{row.count.toLocaleString('en-US')}</td>
				<td class="figure ago">{agoLabel(row.ago)}</td>
				<td class="strip"><TimeStrip values={row.months} /></td>
			</tr>
		{/each}
	</tbody>
</table>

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
