<script lang="ts">
	import { onMount, type Snippet } from 'svelte';
	import { Scrubbing } from '$lib/scrubbing.svelte';
	import DateScrubber from './DateScrubber.svelte';
	import VirtualList, { type ListPlace } from './VirtualList.svelte';

	interface Props {
		/** A guess at each row's height (see `VirtualList`). */
		sizes: ArrayLike<number>;
		/** For each row, the heading row it is under; its own place for a heading. */
		heads?: ArrayLike<number>;
		/** Every month in the list, newest first, as `YYYY-MM`, and its first row. */
		months: [month: string, row: number][];
		/** Draws a row, given its place, the height it has or is guessed to have, and whether it goes by too fast to be worth drawing in full. */
		row: Snippet<[number, number, boolean]>;
		/** How many rows are drawn before the list is measured, and without script. */
		start?: number;
		/** Told which rows are drawn, from one up to another, once the scroll is slow enough to see them. */
		onsee?: (first: number, end: number) => void;
	}

	let { sizes, heads, months, row, start = 0, onsee }: Props = $props();

	let list = $state<VirtualList>();
	let near: [number, number] = [0, 0];
	/** The rows that were drawn in full when a rush began, which stay so. */
	let kept = $state.raw<[number, number]>([0, 0]);
	/** Long enough to be worth jumping about in. */
	let long = $state(false);
	const scrubbing = new Scrubbing({ at: () => list?.at() ?? 0, go: (y) => list?.go(y), onrush: () => (kept = near), onsettle: see });

	/** Tells again which rows are in sight, such as after what was fetched for them failed to come. */
	export function see() {
		if (!scrubbing.rushing && near[1] > near[0]) onsee?.(near[0], near[1]);
	}
	/** Where the reader is, to come back to with `goTo`. */
	export const place = (): ListPlace | undefined => list?.place();
	export const goTo = (to: ListPlace): boolean => !!list?.goTo(to);

	function ondraw(first: number, end: number) {
		near = [first, end];
		see();
	}

	function onlayout(tops: Float64Array, above: number) {
		// A month begins with its first row under the navigation; the newest, at the top of the page.
		const end = above + tops[tops.length - 1];
		scrubbing.layout(months.map(([, row], i) => (i ? above + tops[row] : 0)), end);
		long = months.length > 1 && end > innerHeight * 3;
	}

	onMount(() => scrubbing.follow());
</script>

<!-- A `VirtualList` in order of date, with a `DateScrubber` down the right edge when it is more than a few windows long. -->
<VirtualList bind:this={list} {sizes} {heads} {start} past={scrubbing.rushing || scrubbing.held ? 0.25 : 1} {onlayout} {ondraw}>
	{#snippet row(i, height)}{@render drawn(i, height)}{/snippet}
</VirtualList>
{#snippet drawn(i: number, height: number)}{@render row(i, height, scrubbing.rushing && !(i >= kept[0] && i < kept[1]))}{/snippet}
{#if long}
	<DateScrubber months={months.map(([month]) => month)} place={scrubbing.place} onscrub={scrubbing.scrub} bind:held={scrubbing.held} />
{/if}
