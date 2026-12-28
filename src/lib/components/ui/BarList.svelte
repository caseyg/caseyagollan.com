<script lang="ts">
	interface Row {
		label: string;
		href?: string;
		/** An emoji before the label. */
		icon?: string;
		value: number;
		/** Small words after the label, such as a date. */
		note?: string;
	}

	interface Props {
		/** Names the list for assistive technology. */
		label: string;
		rows: Row[];
		/** What is counted, said after each figure for assistive technology: "words". */
		unit?: string;
		/** Takes a plain press on a row that has an `href`, by its place, in place of following it. */
		onpick?: (row: number) => void;
	}

	let { label, rows, unit = '', onpick }: Props = $props();

	function press(event: MouseEvent, row: number) {
		if (!onpick || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onpick(row);
	}

	const most = $derived(Math.max(1, ...rows.map((row) => row.value)));
</script>

<!-- Named things ranked or listed with one figure each, the figure also drawn as a bar so the list can be read at a glance. -->
<ol class="bar-list" aria-label={label}>
	{#each rows as row, index (index)}
		<li>
			<span class="name">
				{#if row.icon}<span class="icon" aria-hidden="true">{row.icon}</span>{/if}
				{#if row.href}<a href={row.href} onclick={(event) => press(event, index)}>{row.label}</a>{:else}<span>{row.label}</span>{/if}
				{#if row.note}<span class="note">{row.note}</span>{/if}
			</span>
			<span class="bar" aria-hidden="true"><span style:width="{(100 * row.value) / most}%"></span></span>
			<span class="value">{row.value.toLocaleString('en-US')}{#if unit}<span class="visually-hidden"> {unit}</span>{/if}</span>
		</li>
	{/each}
</ol>

<style>
	.bar-list {
		display: grid;
		grid-template-columns: minmax(0, 1fr) minmax(3rem, 22%) max-content;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		padding: 0;
		list-style: none;
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	li {
		display: grid;
		grid-column: 1 / -1;
		grid-template-columns: subgrid;
		align-items: center;
		padding: var(--space-1) 0;
	}

	.name {
		display: flex;
		gap: var(--space-2);
		min-width: 0;
		color: var(--text-secondary);
	}

	.name > :is(a, span:not(.icon, .note)) {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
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

	.icon {
		flex: none;
	}

	.note {
		flex: none;
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.bar {
		height: 0.5em;
		border-radius: 2px;
		background: var(--surface-sunken);
	}

	.bar > span {
		display: block;
		min-width: 2px;
		height: 100%;
		border-radius: 2px;
		background: var(--text-primary);
	}

	.value {
		color: var(--text-primary);
		font-variant-numeric: tabular-nums;
		text-align: end;
	}
</style>
