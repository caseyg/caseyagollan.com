<script lang="ts">
	import ChartTip, { roomAbove } from './ChartTip.svelte';

	interface Bucket {
		/** Said in the tooltip and the table: "March 2024". */
		label: string;
		/** Marked under the axis where it starts something, such as a year. */
		tick?: string;
		/** One figure per series, stacked from the baseline in order. */
		values: number[];
		/** Where pressing the bar goes, such as that month's page. */
		href?: string;
		/** What each figure counts, by name, for the tooltip: a few items and how many more, in the order of `values`. */
		tips?: { items: { icon?: string; text: string }[]; more: number }[];
	}

	interface Props {
		/** Names the chart: its visible title. */
		title: string;
		/** One name per series. With two or more they are stacked and a legend names them. */
		series?: string[];
		/** Equal spans of time, oldest first. */
		buckets: Bucket[];
	}

	let { title, series = [], buckets }: Props = $props();

	const total = (bucket: Bucket) => bucket.values.reduce((sum, value) => sum + value, 0);
	/** A round figure at or above the tallest bar, and the lines under it. */
	function scale(most: number): { top: number; lines: number[] } {
		if (most <= 0) return { top: 1, lines: [] };
		const rough = most / 3;
		const power = 10 ** Math.floor(Math.log10(rough));
		const step = Math.max(1, [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough) ?? 10 * power);
		const top = Math.ceil(most / step) * step;
		return { top, lines: Array.from({ length: Math.round(top / step) }, (_, i) => (i + 1) * step) };
	}
	const axis = $derived(scale(Math.max(0, ...buckets.map(total))));
	const ticks = $derived(buckets.map((bucket, index) => ({ index, tick: bucket.tick })).filter(({ tick }) => tick));
	const count = (value: number) => value.toLocaleString('en-US');

	// The bar being read: under the pointer, or reached with the arrow keys.
	let active = $state<number | undefined>();
	let plot: HTMLElement | undefined = $state();
	let link: HTMLAnchorElement | undefined = $state();
	function point(event: PointerEvent) {
		if (!plot || !buckets.length) return;
		const box = plot.getBoundingClientRect();
		const next = Math.min(buckets.length - 1, Math.max(0, Math.floor(((event.clientX - box.left) / box.width) * buckets.length)));
		// A tap that chooses a bar only says what it is; the tap after it goes.
		if (event.type === 'pointerdown') chosen = event.pointerType === 'touch' && next !== active;
		active = next;
	}
	let chosen = false;
	function go(event: MouseEvent) {
		if (chosen) event.preventDefault();
		chosen = false;
	}
	function step(event: KeyboardEvent) {
		const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
		if (event.key === 'Escape') active = undefined;
		if (event.key === 'Enter') link?.click();
		if (!by || !buckets.length) return;
		event.preventDefault();
		active = Math.min(buckets.length - 1, Math.max(0, (active ?? (by > 0 ? -1 : buckets.length)) + by));
	}
	// A finger lifting is not the pointer going away: what a tap chose stays until a tap somewhere else.
	const leave = (event: PointerEvent) => {
		if (event.pointerType !== 'touch') active = undefined;
	};
	$effect(() => {
		if (active === undefined) return;
		const away = (event: PointerEvent) => {
			if (!plot?.contains(event.target as Node)) active = undefined;
		};
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});
	const shown = $derived(active === undefined ? undefined : buckets[active]);
	const place = $derived(active === undefined ? 0 : ((active + 0.5) / Math.max(1, buckets.length)) * 100);
</script>

<!--
	Counts over time as thin bars, one per span, stacked where there are several series. Pointing at a
	bar (or the arrow keys, once focused) says its figures and, given `tips`, names what each counts under it;
	pressing it (or Enter) follows its `href`. On a touch screen the first tap says, the second goes:
	the link is laid over the bar being read, so a tap that starts on the chart is not yet a press
	of it. The same figures follow as a table for assistive technology, each row linked the same
	way. Series differ by strength of the one ink, not by hue.
-->
<figure class="bar-chart">
	<figcaption>
		<span class="title">{title}</span>
		{#if series.length > 1}
			<span class="legend">
				{#each series as name, index (name)}<span class="key"><span class="swatch series-{index}"></span>{name}</span>{/each}
			</span>
		{/if}
	</figcaption>
	<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
	<div
		class="plot"
		role="group"
		aria-label={title}
		tabindex="0"
		bind:this={plot}
		onpointermove={point}
		onpointerdown={point}
		onpointerleave={leave}
		onkeydown={step}
		onblur={() => (active = undefined)}
	>
		{#each axis.lines as line (line)}
			<span class="line" style:bottom="{(100 * line) / axis.top}%"><span>{count(line)}</span></span>
		{/each}
		<div class="bars" class:few={buckets.length < 40} aria-hidden="true">
			{#each buckets as bucket, index (index)}
				<span class="bar" class:active={index === active}>
					{#each bucket.values as value, at (at)}
						{#if value}<span class="segment series-{at}" style:height="{(100 * value) / axis.top}%"></span>{/if}
					{/each}
				</span>
			{/each}
		</div>
		{#if shown}
			{#if shown.href}
				<a class="go" bind:this={link} href={shown.href} onclick={go} tabindex="-1" aria-label={shown.label} style:left="{(100 * (active ?? 0)) / buckets.length}%" style:width="{100 / buckets.length}%"></a>
			{/if}
			<div class="tip" use:roomAbove={active} style:left={place > 50 ? undefined : `${place}%`} style:right={place > 50 ? `${100 - place}%` : undefined}>
				<ChartTip title={shown.label} groups={shown.values.map((_, index) => shown.tips?.[index] ?? { items: [], more: 0 })}>
					{#snippet figure(index: number)}
						<span class="tip-row">
							{#if series.length > 1}<span class="swatch series-{index}"></span>{/if}
							<span>{series[index] ?? title}</span>
							<span class="tip-value">{count(shown.values[index])}</span>
						</span>
					{/snippet}
				</ChartTip>
			</div>
		{/if}
	</div>
	<div class="ticks" aria-hidden="true">
		{#each ticks as { index, tick } (index)}<span style:left="{(100 * index) / Math.max(1, buckets.length)}%">{tick}</span>{/each}
	</div>
	<table class="visually-hidden">
		<caption>{title}</caption>
		<thead>
			<tr><th scope="col"></th>{#each series.length ? series : [title] as name (name)}<th scope="col">{name}</th>{/each}</tr>
		</thead>
		<tbody>
			{#each buckets as bucket, index (index)}
				{#if total(bucket)}<tr><th scope="row">{#if bucket.href}<a href={bucket.href}>{bucket.label}</a>{:else}{bucket.label}{/if}</th>{#each bucket.values as value, at (at)}<td>{count(value)}</td>{/each}</tr>{/if}
			{/each}
		</tbody>
	</table>
</figure>

<style>
	.bar-chart {
		--series-0: var(--text-primary);
		--series-1: var(--border-strong);
		margin: 0;
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
	}

	figcaption {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-1) var(--space-4);
		margin-bottom: var(--space-3);
	}

	.title {
		color: var(--text-primary);
		font-size: var(--fs-sm);
		font-weight: var(--fw-medium);
	}

	.legend {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-4);
		color: var(--text-secondary);
	}

	.key,
	.tip-row {
		display: flex;
		align-items: center;
		gap: var(--space-2);
	}

	.swatch {
		flex: none;
		width: 0.625rem;
		height: 0.625rem;
		border-radius: 2px;
	}

	.series-0 { background: var(--series-0); }
	.series-1 { background: var(--series-1); }

	.plot {
		position: relative;
		height: 9rem;
		border-bottom: 1px solid var(--border-strong);
		touch-action: pan-y;
	}

	.plot:focus-visible {
		outline: var(--focus-ring);
		outline-offset: var(--space-1);
	}

	.line {
		position: absolute;
		inset-inline: 0;
		border-top: 1px solid var(--border-subtle);
		color: var(--text-muted);
		pointer-events: none;
	}

	.line > span {
		position: absolute;
		bottom: 1px;
		left: 0;
		font-size: var(--fs-2xs);
		font-variant-numeric: tabular-nums;
	}

	.bars {
		position: absolute;
		inset: 0;
		display: flex;
		align-items: stretch;
		gap: 1px;
	}

	/* Few bars are wide ones, so they stand a little further apart. */
	.bars.few {
		gap: var(--space-1);
	}

	.bar {
		display: flex;
		flex: 1;
		flex-direction: column-reverse;
		gap: 1px;
		min-width: 0;
	}

	.bar.active {
		background: var(--surface-1);
	}

	.segment {
		flex: none;
		min-height: 1px;
	}

	.segment:last-child {
		border-radius: 1px 1px 0 0;
	}

	.tip {
		position: absolute;
		bottom: calc(100% + var(--space-1));
		z-index: 1;
		pointer-events: none;
	}

	.tip:global(.below) {
		top: calc(100% + var(--space-1));
		bottom: auto;
	}

	/* The bar being read, as a link: it has no look of its own. */
	.go {
		position: absolute;
		inset-block: 0;
		min-width: 4px;
	}

	.tip-value {
		margin-inline-start: auto;
		padding-inline-start: var(--space-4);
		color: var(--text-primary);
		font-variant-numeric: tabular-nums;
	}

	.ticks {
		position: relative;
		height: 1.25rem;
		margin-top: var(--space-1);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.ticks > span {
		position: absolute;
	}
</style>
