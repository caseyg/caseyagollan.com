<script lang="ts">
	import { Prose } from '$lib/components/ui';
	import VideoEmbed from '$lib/components/ui/VideoEmbed.svelte';
	import { bookmarkedVideo, playerAddress } from '$lib/embedded-video';
	import type { Post } from '$lib/posts-types';

	/** The YouTube or Vimeo video a bookmark is of, playable over its timelens. Nothing until it has one, which also says that the video was still up. */
	let { post }: { post: Pick<Post, 'type' | 'bookmarkOf' | 'content' | 'imageSizes'> } = $props();

	const video = $derived(bookmarkedVideo(post));
	const timeline = $derived(video && post.imageSizes?.[playerAddress(video)]?.timeline);
</script>

{#if video && timeline}
	<div class="bookmark-video"><Prose><VideoEmbed {video} {timeline} /></Prose></div>
{/if}

<style>
	.bookmark-video {
		margin: var(--space-3) 0;
	}

	/* The room above is this component's, not the one words leave around a player. */
	.bookmark-video :global(.prose .embed-video) {
		margin-top: 0;
	}
</style>
