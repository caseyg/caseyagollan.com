<script lang="ts">
	import { untrack, type Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { between, firstAtLeast, layOut, type Wall } from '$lib/masonry';

	interface Props {
		/** Every tile's height over its width: the whole wall is laid out from these. */
		shapes: ArrayLike<number>;
		/** Draws a tile, which fills the box it is given. */
		item: Snippet<[number]>;
		/** Which tiles are drawn before the wall is measured, and without script. */
		start?: [number, number];
		/** Narrowest a column may be, in pixels, and the same for narrow windows. */
		minColumn?: number;
		minColumnNarrow?: number;
		/** Names the list for assistive technology. */
		label?: string;
		/** Told where the tiles are, whenever that changes, and where to scroll for the wall to begin just under the navigation. */
		onlayout?: (wall: Wall, top: number) => void;
		/** Told which tiles are drawn, from one up to another. */
		ondraw?: (first: number, end: number) => void;
	}

	let { shapes, item, start = [0, 0], minColumn = 240, minColumnNarrow = 144, label, onlayout, ondraw }: Props = $props();

	/** How far past the window tiles are drawn, in windows. */
	const PAST = 1.5;

	let list: HTMLUListElement;
	let wall = $state.raw<Wall>();
	let drawn = $state.raw<[number, number]>([0, 0]);
	const tiles = $derived.by(() => {
		const [first, end] = wall ? drawn : start;
		return Array.from({ length: Math.max(0, end - first) }, (_, i) => first + i);
	});
	const px = (n: number) => `${Math.round(n * 100) / 100}px`;

	const follow: Attachment = () => {
		// Another wall is laid out afresh. What the wall itself changes below must not start this again.
		void shapes;
		return untrack(() => {
			let width = 0;
			const top = () => list.getBoundingClientRect().top + scrollY;

			const look = () => {
				if (!wall) return;
				const y = -list.getBoundingClientRect().top;
				const [first, end] = between(wall, y - innerHeight * PAST, y + innerHeight * (1 + PAST));
				if (first === drawn[0] && end === drawn[1]) return;
				drawn = [first, end];
				ondraw?.(first, end);
			};

			const measure = () => {
				if (list.clientWidth === width) return;
				// A turned phone keeps the tile it was on at the top of the window.
				const y = scrollY - top();
				const held = width && wall && y > 0 ? firstAtLeast(wall.tops, y) : -1;
				const off = held >= 0 ? wall!.tops[held] - y : 0;
				width = list.clientWidth;
				const least = innerWidth <= 600 ? minColumnNarrow : minColumn;
				wall = layOut(shapes, { width, min: least, gap: parseFloat(getComputedStyle(list).columnGap) || 0, least: 64 });
				list.style.height = px(wall.height);
				if (held >= 0 && held < shapes.length) scrollTo({ top: top() + wall.tops[held] - off, behavior: 'instant' });
				onlayout?.(wall, top() - (parseFloat(getComputedStyle(list).scrollMarginTop) || 0));
				look();
			};

			drawn = [0, 0];
			measure();
			const sizes = new ResizeObserver(measure);
			sizes.observe(list);
			addEventListener('scroll', look, { passive: true });
			addEventListener('resize', look);
			return () => {
				sizes.disconnect();
				removeEventListener('scroll', look);
				removeEventListener('resize', look);
			};
		});
	};
</script>

<!--
	A waterfall of thousands of tiles of which only those near the window exist. It knows every tile's
	shape beforehand, so it is its full height at once and any part of it can be jumped to.
-->
<ul bind:this={list} class="wall" class:laid={wall} aria-label={label} style:--min="{minColumn}px" style:--min-narrow="{minColumnNarrow}px" {@attach follow}>
	{#each tiles as i (i)}
		<li
			class="tile"
			aria-setsize={shapes.length}
			aria-posinset={i + 1}
			style={wall
				? `width:${px(wall.column)};height:${px(wall.heights[i])};transform:translate(${px(wall.lanes[i] * (wall.column + wall.gap))},${px(wall.tops[i])})`
				: `aspect-ratio:1/${shapes[i]}`}
		>
			{@render item(i)}
		</li>
	{/each}
</ul>

<style>
	.wall {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(var(--min), 100%), 1fr));
		gap: var(--space-3);
		align-items: start;
		margin: 0;
		padding: 0;
		list-style: none;
		scroll-margin-top: calc(var(--nav-lane) + var(--space-3));
	}

	.laid {
		position: relative;
		display: block;
		contain: layout style;
		overflow-anchor: none;
	}

	.tile {
		box-sizing: border-box;
		width: 100%;
		min-height: 4rem;
		border-radius: var(--radius-sm);
		background: var(--surface-1);
	}

	.laid .tile {
		position: absolute;
		top: 0;
		left: 0;
		contain: layout style;
	}

	@media (max-width: 600px) {
		.wall {
			grid-template-columns: repeat(auto-fill, minmax(min(var(--min-narrow), 100%), 1fr));
			gap: var(--space-2);
		}
	}
</style>
