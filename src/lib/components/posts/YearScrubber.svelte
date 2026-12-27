<script lang="ts">
	import { Button, RangeSlider, ScrubberBar } from '$lib/components/ui';

	interface Props {
		/** The years to move between, oldest first: the slider's right end is the newest. */
		years: number[];
		/** The last year shown; the only one unless `from` is earlier. */
		year: number;
		/** The first year shown, for a span of years. */
		from?: number;
		/** How many posts each year has, added up and said under the years. */
		counts?: Record<number, number>;
		/** A year picked, or a span: its first year, then its last. */
		onpick: (year: number, from: number) => void;
		class?: string;
	}

	let { years, year, from = year, counts = {}, onpick, class: className = '' }: Props = $props();

	const last = $derived(Math.max(0, years.length - 1));
	const high = $derived(Math.max(0, years.indexOf(year)));
	const low = $derived(Math.min(high, Math.max(0, years.indexOf(from))));
	const at = (index: number) => Math.min(last, Math.max(0, Math.round(index)));
	const to = (first: number, end: number) => {
		const [a, b] = [years[at(Math.min(first, end))], years[at(Math.max(first, end))]];
		if (a !== undefined && b !== undefined && (a !== from || b !== year)) onpick(b, a);
	};
	const all = $derived(years.length > 1 && low === 0 && high === last);
	const count = $derived(years.slice(low, high + 1).reduce<number | undefined>((sum, each) => (counts[each] === undefined ? sum : (sum ?? 0) + counts[each]), undefined));
</script>

<!--
	A bar for moving between years. The line shows a window over the years in hand: one year wide to
	begin with. Drag the window (or press along the line) to move between years; drag the handle at
	either end to widen it into a span of years, which the arrows either side move whole; widened to
	both ends it is all time. Only years with
	posts are stops, so a handle never rests on an empty one.
-->
<ScrubberBar label="Years" class="year-scrubber {className}">
	<Button variant="icon" size="sm" icon="arrow-start" label="A year earlier" disabled={low <= 0} onclick={() => to(low - 1, high - 1)} />
	<span class="line">
		<RangeSlider labels={['First year', 'Last year']} min={0} max={last} value={[low, high]} valueText={(index) => String(years[at(index)] ?? '')} disabled={years.length < 2} onchange={([first, end]) => to(first, end)} />
	</span>
	<Button variant="icon" size="sm" icon="arrow-end" label="A year later" disabled={high >= last} onclick={() => to(low + 1, high + 1)} />
	<span class="which">
		<strong>{all ? 'All time' : low === high ? year : `${from}–${year}`}</strong>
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
		min-width: 5.5rem;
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
