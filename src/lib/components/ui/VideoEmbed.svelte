<script lang="ts">
	import { playerAddress, type EmbeddedVideo } from '$lib/embedded-video';
	import { PLAYER_ALLOW } from '$lib/utils/sanitizeHtml';
	import { timelines } from './timelines';

	/** A YouTube or Vimeo player as a post shows one, for places that aren't a post's built words. Inside `Prose`. */
	let { video, timeline }: {
		video: EmbeddedVideo;
		/** Names its Timelens files in /timelens/, for the strip under it. */
		timeline?: string;
	} = $props();

	// YouTube's player is followed and moved only when told it will be.
	const src = $derived(playerAddress(video) + (timeline && video.site === 'youtube' ? '?enablejsapi=1' : ''));
</script>

{#key src}
	<div class="video-embed" {@attach timelines}>
		<div class="embed embed-video"><iframe title={video.site === 'youtube' ? 'YouTube video' : 'Vimeo video'} {src} allow={PLAYER_ALLOW} allowfullscreen loading="lazy"></iframe></div>
		{#if timeline}<span class="timelens-room" data-timelens={timeline}></span>{/if}
	</div>
{/key}

<style>
	.video-embed > :global(:last-child) {
		margin-bottom: 0;
	}
</style>
