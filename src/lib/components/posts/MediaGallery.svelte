<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import { afterNavigate, replaceState } from '$app/navigation';
	import { page as address } from '$app/state';
	import { galleryView, scrubs, withView, type GalleryItem, type GalleryView } from '$lib/media-gallery';
	import MediaBar from './MediaBar.svelte';
	import MediaWall from './MediaWall.svelte';
	import TimelensStack from './TimelensStack.svelte';

	interface Props extends ComponentProps<typeof MediaWall> {
		/** The page it is, for `MediaBar`. */
		current: ComponentProps<typeof MediaBar>['current'];
		own?: boolean;
		/** The videos that have a timelens. With any, they can be shown instead of the wall. */
		strips?: GalleryItem[];
		/** Which of the two is shown at first. A page built ahead can't know, and reads it from its address. */
		view?: GalleryView;
	}

	let { current, own, strips = [], view = 'thumbnails', label, ...wall }: Props = $props();

	let shown = $derived(view);
	afterNavigate(() => { shown = galleryView(new URLSearchParams(location.search)); });

	/** Kept in the address, as the feed's own switches are. */
	function show(next: GalleryView) {
		shown = next;
		replaceState(withView(location.pathname + location.search, next), address.state);
	}
</script>

<!-- Photos or videos under the bar that leads between their pages: a wall of them, or the videos' timelenses. -->
<div class:scrubbed={scrubs(wall)}>
	<MediaBar {current} {own} view={shown} onview={strips.length ? show : undefined} />
	{#if shown === 'timelens' && strips.length}
		<TimelensStack items={strips} {label} />
	{:else}
		<MediaWall {...wall} {label} />
	{/if}
</div>

<style>
	/* Room for the scrubber's years, where they are always shown; kept in either view, so the switch stays put. */
	@media (hover: hover) and (pointer: fine) and (min-width: 900px) {
		.scrubbed {
			padding-inline-end: var(--space-6);
		}
	}
</style>
