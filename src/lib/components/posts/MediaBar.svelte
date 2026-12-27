<script lang="ts">
	import { SegmentedPill } from '$lib/components/ui';
	import { MEDIA_KINDS, MEDIA_LABELS, mediaHref, type MediaKind } from '$lib/media-gallery';
	import FeedScope from './FeedScope.svelte';

	interface Props {
		/** The page it stands on: photo posts, video posts, or a gallery of every image or video. */
		current: 'photo' | 'video' | MediaKind;
		/** The gallery keeps to Casey's own. */
		own?: boolean;
	}

	let { current, own = false }: Props = $props();

	const kind = $derived(MEDIA_KINDS.find((one) => one === current));
</script>

<!--
	Over the photos and videos pages: from the posts that are a photo or a video to every image and
	every video in any post, and there, whose (`FeedScope`).
-->
<div class="media-bar">
	<SegmentedPill
		label="Photos and videos"
		size="md"
		tone="quiet"
		segments={[
			{ label: 'Photos', href: '/type/photos/', current: current === 'photo' },
			{ label: 'Videos', href: '/type/videos/', current: current === 'video' },
			...MEDIA_KINDS.map((one) => ({ label: MEDIA_LABELS[one], href: mediaHref(one, own), current: current === one }))
		]}
	/>
	{#if kind}<FeedScope facets={{ own: own || undefined }} href={(mine) => mediaHref(kind, mine)} />{/if}
</div>

<style>
	.media-bar {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
		margin-block-end: var(--space-4);
	}
</style>
