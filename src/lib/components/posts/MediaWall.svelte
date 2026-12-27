<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { DateScrubber, VirtualMasonry } from '$lib/components/ui';
	import type { Wall } from '$lib/masonry';
	import { Scrubbing } from '$lib/scrubbing.svelte';
	import { GALLERY_PAGE, type GalleryItem, type GalleryPlan } from '$lib/media-gallery';
	import PhotoTile from './PhotoTile.svelte';

	interface Props extends GalleryPlan {
		/** The page of tiles that came with the wall, and which it is. */
		items: GalleryItem[];
		page?: number;
		/** Gives a page of tiles, at once if it has been here before. */
		load: (page: number) => GalleryItem[] | Promise<GalleryItem[]>;
		/** Names the list for assistive technology. */
		label: string;
	}

	let { shapes, months, items, page = 1, load, label }: Props = $props();

	const from = $derived((page - 1) * GALLERY_PAGE);
	const pages = new SvelteMap<number, GalleryItem[]>();
	const asked = new Set<number>();
	const find = (i: number): GalleryItem | undefined => (i >= from && i < from + items.length ? items[i - from] : pages.get(Math.floor(i / GALLERY_PAGE) + 1)?.[i % GALLERY_PAGE]);

	let near: [number, number] = [0, 0];
	/** The tiles that had their pictures when a rush began, which keep them. The others are only their shape until it is over. */
	let kept = $state.raw<[number, number]>([0, 0]);
	const scrubbing = new Scrubbing({ at: () => scrollY, go: (y) => scrollTo({ top: y, behavior: 'instant' }), onrush: () => (kept = near), onsettle: fill });
	let laid = false;

	async function fetchPage(number: number) {
		if (asked.has(number) || pages.has(number) || (number === page && items.length)) return;
		asked.add(number);
		try {
			const got = load(number);
			pages.set(number, Array.isArray(got) ? got : await got);
		} catch {
			// Asked for again if it is still wanted by then.
			setTimeout(fill, 3000);
		} finally {
			asked.delete(number);
		}
	}

	function fill() {
		if (scrubbing.rushing || near[1] <= near[0]) return;
		for (let number = Math.floor(near[0] / GALLERY_PAGE) + 1; number <= Math.floor((near[1] - 1) / GALLERY_PAGE) + 1; number++) void fetchPage(number);
	}

	function ondraw(first: number, last: number) {
		near = [first, last];
		fill();
	}

	function onlayout(wall: Wall, above: number) {
		if (!laid && from > 0 && !scrollY) scrollTo({ top: above + wall.tops[from], behavior: 'instant' });
		laid = true;
		// A month begins with its first tile under the navigation; the newest, at the top of the page.
		scrubbing.layout(months.map(([, i], n) => (n ? above + wall.tops[i] : 0)), above + wall.height);
	}

	onMount(() => scrubbing.follow());
</script>

<!--
	Every picture or video of a gallery on one wall, newest first, each tile linking to the post it is in,
	with a `DateScrubber` down the right edge. Only the tiles near the window exist, and what is in them is
	fetched when the wall is scrolled to them.
-->
<div class:scrubbed={months.length > 1}>
	<VirtualMasonry {shapes} {label} start={[from, from + items.length]} {onlayout} {ondraw}>
		{#snippet item(i)}
			{@const one = !scrubbing.rushing || (i >= kept[0] && i < kept[1]) ? find(i) : undefined}
			{#if one}
				<PhotoTile
					fill
					photo={{ url: one.src ?? '', alt: one.alt, width: one.width, height: one.height }}
					video={one.video}
					href={one.href}
					dateKey={one.date}
					count={one.count}
					by={one.by}
				/>
			{/if}
		{/snippet}
	</VirtualMasonry>
</div>
{#if months.length > 1}
	<DateScrubber months={months.map(([month]) => month)} place={scrubbing.place} onscrub={scrubbing.scrub} bind:held={scrubbing.held} />
{/if}

<style>
	/* Room for the years, where they are always shown. */
	@media (hover: hover) and (pointer: fine) and (min-width: 900px) {
		.scrubbed {
			padding-inline-end: var(--space-6);
		}
	}
</style>
