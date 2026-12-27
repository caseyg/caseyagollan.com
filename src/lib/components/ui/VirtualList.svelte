<script module lang="ts">
	/** A row and how far below the top of the window it is: a place in a list that holds whatever the rows above it come to measure. */
	export interface ListPlace {
		row: number;
		off: number;
	}
</script>

<script lang="ts">
	import { onMount, untrack, type Snippet } from 'svelte';
	import { firstAtLeast } from '$lib/masonry';
	import { stackRows } from '$lib/post-stream';

	interface Props {
		/** A guess at each row's height, used until the row has been drawn and measured. Rows may be added at the end. */
		sizes: ArrayLike<number>;
		/** Draws a row, given its place and the height it has or is guessed to have. */
		row: Snippet<[number, number]>;
		/** For each row, the heading row it is under; its own place for a heading. Headings are drawn bare, so they can stick to the top of the window. */
		heads?: ArrayLike<number>;
		/** How many rows are drawn before the list is measured, and without script. */
		start?: number;
		/** Going by too fast to see: a few bare shapes stand in for the rows, and no row is drawn or dropped until it is over. */
		rushing?: boolean;
		/** Told where the rows are on the page, whenever that changes: where each begins, and where to scroll for the list to begin under the navigation. */
		onlayout?: (tops: Float64Array, above: number) => void;
		/** Told which rows are drawn, from one up to another. */
		ondraw?: (first: number, end: number) => void;
	}

	let { sizes, row, heads, start = 0, rushing = false, onlayout, ondraw }: Props = $props();

	/** How far past the window rows are drawn, in windows. */
	const PAST = 1;

	// TEST ONLY, to be taken out before merging: finds what fills iPhone Safari's memory.
	let trying = $state('');
	onMount(() => void (trying = new URLSearchParams(location.search).get('try') ?? ''));

	let list: HTMLDivElement;
	let box: HTMLDivElement;
	// Read when a row is drawn; what changes later is put right through `tops`.
	// svelte-ignore non_reactive_update
	let heights = new Float64Array(0);
	let tops = $state.raw<Float64Array>();
	let drawn = $state.raw<[number, number]>([0, 0]);
	/**
	 * How far the rows sit from where their heights would put them. When a row above the window turns out
	 * taller than guessed, the ones in view must not move, and scrolling to make up for it would stop a
	 * phone's glide. So the difference is kept here, and made up once the page is still.
	 */
	let drift = $state(0);
	let above = 0;

	const range = $derived(tops ? drawn : ([0, start] as const));
	const pinned = $derived(heads && range[1] > range[0] && heads[range[0]] < range[0] ? heads[range[0]] : -1);
	const rows = $derived.by(() => {
		const list = Array.from({ length: Math.max(0, range[1] - range[0]) }, (_, i) => range[0] + i);
		return pinned >= 0 ? [pinned, -1, ...list] : list;
	});

	const scrolled = () => -list.getBoundingClientRect().top;
	/** The line under the navigation, from the top of the window. */
	const line = () => parseFloat(getComputedStyle(list).scrollMarginTop) || 0;

	/** Where the page is scrolled to, were every row where its height puts it. */
	export const at = (): number => scrollY - drift;

	/** Being scrubbed: the page stays where it is, and the rows go by in its window. */
	let gliding = $state(false);

	/** Shows the rows that are at `y` where the page is now. `go` then takes the page there. */
	export function glide(y: number) {
		if (!tops) return;
		if (!gliding) {
			gliding = true;
			// Somewhere in the list with nothing else in the window.
			const { top, bottom } = list.getBoundingClientRect();
			if (top > 0) scrollTo({ top: scrollY + top + innerHeight, behavior: 'instant' });
			else if (bottom < innerHeight) scrollTo({ top: scrollY + bottom - innerHeight * 2, behavior: 'instant' });
		}
		drift = scrollY - y;
		look();
	}

	export function go(y: number) {
		gliding = false;
		if (drift && tops) list.style.height = `${tops[tops.length - 1]}px`;
		drift = 0;
		scrollTo({ top: y, behavior: 'instant' });
		look();
	}

	/** The row to hold still: the first to begin in view, else the one in view. None when the list begins in view. */
	function holding(): number {
		if (!tops) return 0;
		const y = scrolled() - drift + line() - 1;
		const next = firstAtLeast(tops, y);
		const count = tops.length - 1;
		return Math.max(0, next >= count || (next > 0 && tops[next] > y + innerHeight * 0.75) ? next - 1 : next);
	}

	export function place(): ListPlace {
		const held = holding();
		return { row: held, off: (tops?.[held] ?? 0) - (scrolled() - drift) };
	}

	/** Says whether it got there: a list that is still to be added to may be too short. */
	export function goTo({ row, off }: ListPlace): boolean {
		if (!tops || row >= tops.length - 1) return false;
		drift = 0;
		const y = scrolled() * -1 + scrollY + tops[row] - off;
		scrollTo({ top: y, behavior: 'instant' });
		look();
		return Math.abs(scrollY - y) < 2;
	}

	function told() {
		above = scrollY + list.getBoundingClientRect().top;
		onlayout?.(tops!, above - line());
	}

	/** Puts the rows where their heights say, and the page with them, so nothing is seen to move. */
	function makeUp() {
		if (!drift || gliding) return;
		const by = drift;
		drift = 0;
		list.style.height = `${tops![tops!.length - 1]}px`;
		if (list.firstElementChild instanceof HTMLElement) list.firstElementChild.style.height = `${tops![pinned >= 0 ? pinned : range[0]]}px`;
		scrollBy({ top: -by, behavior: 'instant' });
	}

	function look() {
		if (!tops || rushing) return;
		const y = scrolled() - drift;
		const count = tops.length - 1;
		const first = Math.max(0, Math.min(count, firstAtLeast(tops, y - innerHeight * PAST) - 1));
		const end = Math.min(count, firstAtLeast(tops, y + innerHeight * (1 + PAST)));
		if (first !== drawn[0] || end !== drawn[1]) {
			drawn = [first, end];
			ondraw?.(first, end);
		}
		if (Math.abs(scrollY + list.getBoundingClientRect().top - above) > 1) told();
	}

	/** The rows on the page, in the order of `box`'s children. */
	let there: number[] = [];

	function measure() {
		if (!tops) return;
		const held = holding();
		const was = tops[held];
		let changed = false;
		there.forEach((i, at) => {
			// A heading is drawn bare, in a box that is not there for layout.
			const bare = i >= 0 && heads?.[i] === i;
			const target = bare ? box.children[at]?.firstElementChild : box.children[at];
			if (i < 0 || !target || i >= heights.length) return;
			let height = target.getBoundingClientRect().height;
			if (bare) {
				const style = getComputedStyle(target);
				height += parseFloat(style.marginTop) + parseFloat(style.marginBottom);
			}
			if (Math.abs(height - heights[i]) < 0.5) return;
			heights[i] = height;
			changed = true;
		});
		if (!changed) return;
		tops = stackRows(heights);
		drift -= tops[held] - was;
		told();
		look();
	}

	$effect(() => {
		there = rows;
		untrack(measure);
	});

	// The rows that were there keep what they measured; the rest are guessed.
	$effect.pre(() => {
		const next = Float64Array.from(sizes);
		untrack(() => {
			next.set(heights.subarray(0, next.length));
			heights = next;
			if (!tops) return;
			tops = stackRows(heights);
			told();
			look();
		});
	});

	$effect(() => {
		void rushing;
		untrack(look);
	});

	onMount(() => {
		tops = stackRows(heights);
		told();
		look();
		// One watch over all the rows, for what grows once it is drawn.
		const sizing = new ResizeObserver(measure);
		sizing.observe(box);
		let touching = false;
		let still: ReturnType<typeof setTimeout> | undefined;
		const rest = () => {
			clearTimeout(still);
			still = setTimeout(() => (touching ? undefined : makeUp()), 160);
		};
		const onscroll = () => {
			// At either end of the page there is no room left to be out by.
			if (drift && (drawn[0] === 0 || scrolled() < innerHeight)) makeUp();
			look();
			rest();
		};
		const down = () => (touching = true);
		const up = (event: TouchEvent) => {
			touching = event.touches.length > 0;
			rest();
		};
		addEventListener('scroll', onscroll, { passive: true });
		addEventListener('resize', look);
		addEventListener('touchstart', down, { passive: true });
		addEventListener('touchend', up, { passive: true });
		addEventListener('touchcancel', up, { passive: true });
		return () => {
			clearTimeout(still);
			sizing.disconnect();
			removeEventListener('scroll', onscroll);
			removeEventListener('resize', look);
			removeEventListener('touchstart', down);
			removeEventListener('touchend', up);
			removeEventListener('touchcancel', up);
		};
	});
</script>

<!--
	A list of thousands of rows of any height, of which only those near the window exist. It is as long as
	its rows are guessed to be until they are drawn, and what is in view stays where it is as the guesses
	are put right, so any part of it can be jumped to. While it goes by too fast to see, nothing is drawn: iPhone Safari
	gives up on a page that keeps making and dropping rows.
-->
<div bind:this={list} class="list" class:rushing class:unstuck={trying === '1' || trying === '3' || trying === '4'} class:placed={trying === '4' || trying === '5' || trying === '6'} class:lowered={trying === '6'} class:blank={trying === '4'} style:height={tops ? `${tops[tops.length - 1] + (gliding ? 0 : drift)}px` : undefined}>
	<div style:height="{tops ? tops[pinned >= 0 ? pinned : range[0]] + drift : 0}px"></div>
	<div bind:this={box} class="box" style:--down="{tops ? tops[pinned >= 0 ? pinned : range[0]] + drift : 0}px">
		{#each rows as i (i)}
			{#if i < 0}
				<div style:height="{tops ? tops[range[0]] - tops[pinned + 1] : 0}px"></div>
			{:else}
				<div class={heads?.[i] === i ? 'bare' : 'row'}>{@render row(i, heights[i] ?? sizes[i])}</div>
			{/if}
		{/each}
	</div>
	<div class="shapes" aria-hidden="true"><div>{#each { length: 5 } as _, i (i)}<span></span>{/each}</div></div>
</div>

<style>
	/* A first heading's margin is part of the list, as it is measured, not of what is above it. */
	.list {
		position: relative;
		display: flow-root;
		overflow-anchor: none;
		scroll-margin-top: var(--sticky-top, 0px);
	}

	/* Keeps the margins of what is in a row inside it, where they are measured. */
	.row {
		display: flow-root;
	}

	.bare {
		display: contents;
	}

	.shapes {
		display: none;
	}

	/* Laid over the list, as long as it is, so they start and end where it does. */
	.rushing > .shapes {
		position: absolute;
		inset: 0;
		display: block;
	}

	.shapes > div {
		position: sticky;
		top: var(--sticky-top, 0px);
		display: grid;
		gap: var(--space-5);
		height: calc(100dvh - var(--sticky-top, 0px));
	}

	.placed {
		display: block;
		contain: layout style;
	}

	.placed > :first-child {
		display: none;
	}

	.placed > .box {
		position: absolute;
		top: 0;
		left: 0;
		width: 100%;
		transform: translate(0, var(--down));
	}

	.lowered > .box {
		top: var(--down);
		transform: none;
	}

	.blank > .shapes {
		display: none !important;
	}

	.unstuck :global(:is(h2, h3)) {
		position: static !important;
	}

	.unstuck > .shapes > div {
		position: fixed;
		inset-inline: 0;
	}

	.shapes span {
		background: var(--surface-1);
	}

	.rushing .row,
	.rushing .bare {
		visibility: hidden;
	}
</style>
