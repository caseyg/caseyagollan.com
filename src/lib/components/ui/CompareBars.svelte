<script lang="ts">
	interface Row {
		label: string;
		/** Where the label goes, such as a list of what the row counts. */
		href?: string;
		/** The figure now. */
		now: number;
		/** The figure it is set against. */
		then: number;
	}

	interface Props {
		/** Names the comparison for assistive technology. */
		label: string;
		/** What `now` and `then` are, as column headings: "2026", "2025". */
		nowLabel: string;
		thenLabel: string;
		rows: Row[];
		/** Takes a plain press on a row that has an `href`, by its place, in place of following it. */
		onpick?: (row: number) => void;
	}

	let { label, nowLabel, thenLabel, rows, onpick }: Props = $props();

	function press(event: MouseEvent, row: number) {
		if (!onpick || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
		event.preventDefault();
		onpick(row);
	}

	/** How far a bar reaches at most: eight times as much, or an eighth. */
	const REACH = 3;
	const reach = (row: Row) => {
		if (!row.then) return row.now ? REACH : 0;
		if (!row.now) return -REACH;
		return Math.max(-REACH, Math.min(REACH, Math.log2(row.now / row.then)));
	};
	const number = (n: number) => Math.round(n).toLocaleString('en-US');
	/** "2.5×", "−40%", "+12%", "same", "new". */
	function change(row: Row): string {
		if (!row.then) return row.now ? 'new' : '–';
		const ratio = row.now / row.then;
		if (Math.abs(ratio - 1) < 0.005) return 'same';
		if (ratio >= 2) return `${ratio >= 10 ? Math.round(ratio) : Math.round(ratio * 10) / 10}×`;
		return `${ratio > 1 ? '+' : '−'}${Math.round(Math.abs(ratio - 1) * 100)}%`;
	}
</script>

<!--
	Measures set against an earlier stretch of time: a bar per measure either side of a centre line,
	to the right for more than before and to the left for less, as long as how many times more or
	less (on a doubling scale, up to eight times). The two figures and the change are written beside it.
-->
<table class="compare-bars" aria-label={label}>
	<thead>
		<tr>
			<td></td>
			<th scope="col">{nowLabel}</th>
			<th scope="col">{thenLabel}</th>
			<td aria-hidden="true"></td>
			<td><span class="visually-hidden">Change</span></td>
		</tr>
	</thead>
	<tbody>
		{#each rows as row, index (row.label)}
			{@const by = reach(row)}
			<tr>
				<th scope="row">{#if row.href}<a href={row.href} onclick={(event) => press(event, index)}>{row.label}</a>{:else}{row.label}{/if}</th>
				<td class="figure">{number(row.now)}</td>
				<td class="figure then">{number(row.then)}</td>
				<td class="track" aria-hidden="true">
					<span class="bar" class:less={by < 0} style:width="{(50 * Math.abs(by)) / REACH}%"></span>
				</td>
				<td class="change">{change(row)}</td>
			</tr>
		{/each}
	</tbody>
</table>

<style>
	.compare-bars {
		width: 100%;
		border-collapse: collapse;
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-snug);
	}

	th,
	td {
		padding: var(--space-1) 0;
		padding-inline-start: var(--space-3);
		font-weight: var(--fw-regular);
		white-space: nowrap;
	}

	th[scope='row'] {
		padding-inline-start: 0;
		color: var(--text-secondary);
		text-align: start;
	}

	thead th {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		text-align: end;
	}

	.figure {
		color: var(--text-primary);
		text-align: end;
	}

	.then {
		color: var(--text-muted);
	}

	.track {
		position: relative;
		width: 40%;
		min-width: 4rem;
	}

	/* The centre line. */
	.track::before {
		content: '';
		position: absolute;
		inset-block: 0;
		left: calc(50% + var(--space-3) / 2);
		border-left: 1px solid var(--border-strong);
	}

	.bar {
		position: absolute;
		top: 50%;
		left: calc(50% + var(--space-3) / 2);
		height: 0.6rem;
		translate: 0 -50%;
		border-radius: 0 2px 2px 0;
		background: var(--chart-ink);
	}

	.bar.less {
		translate: -100% -50%;
		border-radius: 2px 0 0 2px;
		background: color-mix(in srgb, var(--chart-ink) 40%, transparent);
	}

	.change {
		color: var(--text-secondary);
		font-size: var(--fs-xs);
		text-align: end;
	}

	th a {
		color: inherit;
		text-decoration: none;
	}

	th a:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}
</style>
