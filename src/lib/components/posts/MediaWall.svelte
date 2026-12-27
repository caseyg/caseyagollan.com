<script lang="ts">
	import { onMount } from 'svelte';
	import { SvelteMap } from 'svelte/reactivity';
	import { DateScrubber, VirtualMasonry } from '$lib/components/ui';
	import { heightAt, placeAt, type Wall } from '$lib/masonry';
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

	/** Going by too fast to see. Tiles that come into view meanwhile are only their shape, and nothing is fetched for them. */
	let rushing = $state(false);
	let near: [number, number] = [0, 0];
	/** The tiles that had their pictures when the rush began, which keep them. */
	let kept = $state.raw<[number, number]>([0, 0]);

	/** Where the scroll is at the start of each month, and at the end of the last. */
	let starts = $state.raw<number[]>([]);
	let end = $state(0);
	let place = $state(0);
	let held = $state(false);
	/** Where the scrubber last put the page. The place it was given stands until the page is scrolled some other way: the last months can't reach the top of the window. */
	let put = -1;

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
		if (rushing || near[1] <= near[0]) return;
		for (let number = Math.floor(near[0] / GALLERY_PAGE) + 1; number <= Math.floor((near[1] - 1) / GALLERY_PAGE) + 1; number++) void fetchPage(number);
	}

	function ondraw(first: number, last: number) {
		near = [first, last];
		fill();
	}

	function onlayout(wall: Wall, above: number) {
		// A month begins with its first tile under the navigation; the newest, at the top of the page.
		const first = put < 0 && !starts.length && from > 0 && !scrollY;
		starts = months.map(([, i], n) => (n ? above + wall.tops[i] : 0));
		end = above + wall.height;
		if (first) scrollTo({ top: above + wall.tops[from], behavior: 'instant' });
		place = placeAt(starts, end, scrollY);
	}

	onMount(() => {
		let y = scrollY;
		let settled: ReturnType<typeof setTimeout> | undefined;
		const onscroll = () => {
			if (!rushing && Math.abs(scrollY - y) > innerHeight * 0.75) {
				kept = near;
				rushing = true;
			}
			y = scrollY;
			if (rushing) {
				clearTimeout(settled);
				settled = setTimeout(() => {
					rushing = false;
					fill();
				}, 90);
			}
			if (held || Math.abs(scrollY - put) <= 1) return;
			put = -1;
			place = placeAt(starts, end, scrollY);
		};
		addEventListener('scroll', onscroll, { passive: true });
		return () => {
			removeEventListener('scroll', onscroll);
			clearTimeout(settled);
			cancelAnimationFrame(going);
		};
	});

	let going = 0;
	function scrub(to: number) {
		place = to;
		// One scroll a frame, however fast the drag.
		going ||= requestAnimationFrame(() => {
			going = 0;
			scrollTo({ top: heightAt(starts, end, place), behavior: 'instant' });
			put = scrollY;
		});
	}
</script>

<!--
	Every picture or video of a gallery on one wall, newest first, each tile linking to the post it is in,
	with a `DateScrubber` down the right edge. Only the tiles near the window exist, and what is in them is
	fetched when the wall is scrolled to them.
-->
<div class:scrubbed={months.length > 1}>
	<VirtualMasonry {shapes} {label} start={[from, from + items.length]} {onlayout} {ondraw}>
		{#snippet item(i)}
			{@const one = !rushing || (i >= kept[0] && i < kept[1]) ? find(i) : undefined}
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
	<DateScrubber months={months.map(([month]) => month)} {place} onscrub={scrub} bind:held />
{/if}

<style>
	/* Room for the years, where they are always shown. */
	@media (hover: hover) and (pointer: fine) and (min-width: 900px) {
		.scrubbed {
			padding-inline-end: var(--space-6);
		}
	}
</style>
