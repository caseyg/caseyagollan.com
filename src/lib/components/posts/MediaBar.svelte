<script lang="ts">
	import { SegmentedPill } from '$lib/components/ui';
	import { MEDIA_KINDS, MEDIA_LABELS, mediaHref, withView, type GalleryView, type MediaKind } from '$lib/media-gallery';
	import FeedScope from './FeedScope.svelte';

	interface Props {
		/** The page it stands on: photo posts, video posts, or a gallery of every image or video. */
		current: 'photo' | 'video' | MediaKind;
		/** The gallery keeps to Casey's own. */
		own?: boolean;
		/** How the videos are shown, kept in the links to other videos. */
		view?: GalleryView;
		/** Told of another view; without it there is no choosing one. */
		onview?: (view: GalleryView) => void;
	}

	let { current, own = false, view = 'thumbnails', onview }: Props = $props();

	const kind = $derived(MEDIA_KINDS.find((one) => one === current));
</script>

<!--
	Over the photos and videos pages: from the posts that are a photo or a video to every image and
	every video in any post, and there, whose (`FeedScope`). Videos can also be shown by their timelenses.
-->
<div class="media-bar">
	<SegmentedPill
		label="Photos and videos"
		size="md"
		tone="quiet"
		segments={[
			{ label: 'Photos', href: '/type/photos/', current: current === 'photo' },
			{ label: 'Videos', href: withView('/type/videos/', view), current: current === 'video' },
			...MEDIA_KINDS.map((one) => ({ label: MEDIA_LABELS[one], href: one === 'videos' ? withView(mediaHref(one, own), view) : mediaHref(one, own), current: current === one }))
		]}
	/>
	{#if kind || onview}
		<div class="end">
			{#if onview}
				<SegmentedPill
					label="Show videos as"
					size="md"
					tone="quiet"
					value={view}
					onValueChange={(next) => onview(next as GalleryView)}
					segments={[
						{ label: 'Thumbnails', value: 'thumbnails' },
						{ label: 'Timelenses', value: 'timelens' }
					]}
				/>
			{/if}
			{#if kind}<FeedScope facets={{ own: own || undefined }} href={(mine) => withView(mediaHref(kind, mine), view)} />{/if}
		</div>
	{/if}
</div>

<style>
	.media-bar,
	.end {
		display: flex;
		flex-wrap: wrap;
		justify-content: space-between;
		gap: var(--space-2) var(--space-4);
	}

	.media-bar {
		margin-block-end: var(--space-4);
	}
</style>
