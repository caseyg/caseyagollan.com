<script lang="ts">
	interface Row {
		label: string;
		/** One value per column, already worded ("1,204", "38%"). */
		values: string[];
		/** A part of the row above it. */
		indent?: boolean;
		/** Starts a new group: a little air above. */
		gap?: boolean;
	}

	interface Props {
		/** Names the table for assistive technology. */
		label: string;
		/** A heading per value column, such as the spans of time compared. Leave out for a table of single figures. */
		columns?: string[];
		rows: Row[];
	}

	let { label, columns = [], rows }: Props = $props();
</script>

<!-- Figures side by side: a measure per row, a span of time (or anything else compared) per column. -->
<table class="stat-table" aria-label={label}>
	{#if columns.length}
		<thead>
			<tr>
				<td></td>
				{#each columns as column (column)}<th scope="col">{column}</th>{/each}
			</tr>
		</thead>
	{/if}
	<tbody>
		{#each rows as row (row.label)}
			<tr class:indent={row.indent} class:gap={row.gap}>
				<th scope="row">{row.label}</th>
				{#each row.values as value, index (index)}<td>{value}</td>{/each}
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.stat-table {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		font-variant-numeric: tabular-nums;
	}

	th,
	td {
		padding: var(--space-1) 0 var(--space-1) var(--space-4);
		font-weight: var(--fw-regular);
		text-align: end;
		white-space: nowrap;
	}

	thead th {
		padding-bottom: var(--space-2);
		color: var(--text-muted);
	}

	tbody th {
		padding-inline-start: 0;
		color: var(--text-secondary);
		text-align: start;
		white-space: normal;
	}

	tbody td {
		color: var(--text-primary);
	}

	.indent th {
		padding-inline-start: var(--space-4);
		color: var(--text-muted);
	}

	.gap > * {
		padding-top: var(--space-4);
	}
</style>
