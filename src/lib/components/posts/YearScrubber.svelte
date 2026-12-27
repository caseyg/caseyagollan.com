<script lang="ts">
	import { Button, ScrubberBar, Slider } from '$lib/components/ui';

	interface Props {
		/** The years to move between, oldest first: the slider's right end is the newest. */
		years: number[];
		/** The year shown. */
		year: number;
		/** How many posts each year has, said under the year. */
		counts?: Record<number, number>;
		onpick: (year: number) => void;
		class?: string;
	}

	let { years, year, counts = {}, onpick, class: className = '' }: Props = $props();

	const last = $derived(Math.max(0, years.length - 1));
	const index = $derived(Math.max(0, years.indexOf(year)));
	const to = (at: number) => {
		const next = years[Math.min(last, Math.max(0, Math.round(at)))];
		if (next !== undefined && next !== year) onpick(next);
	};
	const count = $derived(counts[year]);
</script>

<!--
	A bar for moving between years: drag the slider or press along it, step a year with the arrows
	either side (or the arrow keys on the slider), Home and End for the first and the newest. Only
	years with posts are stops, so the slider never rests on an empty one.
-->
<ScrubberBar label="Year" class="year-scrubber {className}">
	<Button variant="icon" size="sm" icon="arrow-start" label="The year before" disabled={index <= 0} onclick={() => to(index - 1)} />
	<span class="line">
		<Slider label="Year" min={0} max={last} step={1} value={index} valueText={String(year)} disabled={years.length < 2} onchange={to} />
	</span>
	<Button variant="icon" size="sm" icon="arrow-end" label="The year after" disabled={index >= last} onclick={() => to(index + 1)} />
	<span class="which">
		<strong>{year}</strong>
		{#if count !== undefined}<span class="count">{count.toLocaleString('en-US')} {count === 1 ? 'post' : 'posts'}</span>{/if}
	</span>
</ScrubberBar>

<style>
	:global(.year-scrubber) {
		padding-inline: var(--space-1) var(--space-3);
	}

	.line {
		flex: 1 1 8rem;
		min-width: 0;
	}

	.which {
		display: flex;
		flex-direction: column;
		align-items: flex-end;
		min-width: 4.5rem;
		color: var(--text-primary);
		font-variant-numeric: tabular-nums;
		line-height: var(--lh-tight);
		white-space: nowrap;
	}

	strong {
		font-weight: var(--fw-semibold);
	}

	.count {
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
</style>
