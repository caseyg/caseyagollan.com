<script lang="ts">
	interface Row {
		label: string;
		/** Where the label goes, such as the page that lists what the row counts. */
		href?: string;
		/** Words listed in place of the label, each one a link where `wordHref` is given. */
		words?: string[];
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
		/** Where a listed word goes, such as a search for it. */
		wordHref?: (word: string) => string;
		/** Takes a plain press on a listed word, in place of following its link. */
		onword?: (word: string) => void;
	}

	let { label, columns = [], rows, wordHref, onword }: Props = $props();

	function press(event: MouseEvent, word: string) {
		if (!onword || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onword(word);
	}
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
				<th scope="row">{#if row.words && wordHref}{#each row.words as word, at (word)}{at ? ', ' : ''}<a href={wordHref(word)} onclick={(event) => press(event, word)}>{word}</a>{/each}{:else if row.href}<a href={row.href}>{row.label}</a>{:else}{row.label}{/if}</th>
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

	a {
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}
</style>
