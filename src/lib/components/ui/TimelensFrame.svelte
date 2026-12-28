<script lang="ts">
	import { frameAt, timelensFrames, type TimelensFrame } from '$lib/timelens';

	interface Props {
		/** Names the video's files in /timelens/. */
		id: string;
		/** How far through the film, 0 to 1. */
		at: number;
	}

	let { id, at }: Props = $props();

	let frames = $state.raw<TimelensFrame[]>([]);
	let wide = $state(0);
	let high = $state(0);
	const frame = $derived(frameAt(frames, at * (frames.at(-1)?.to ?? 0)));
	/** Covers the box, as the picture under it does. */
	const scale = $derived(frame ? Math.max(wide / frame.width, high / frame.height) : 1);

	$effect(() => {
		let left = false;
		// Without its frames the picture under it stays as it is.
		timelensFrames(id).then((read) => { if (!left) frames = read; }, () => {});
		return () => { left = true; };
	});
</script>

<!-- One moment of a film from its Timelens frames, laid over the picture that stands for it. Fills the nearest positioned box. -->
<span class="cover" aria-hidden="true" bind:clientWidth={wide} bind:clientHeight={high}>
	{#if frame}
		<span class="frame" style:width="{frame.width}px" style:height="{frame.height}px" style:scale={scale} style:background-image="url('/timelens/{frame.file}')" style:background-position="{-frame.x}px {-frame.y}px"></span>
	{/if}
</span>

<style>
	.cover {
		position: absolute;
		inset: 0;
		overflow: hidden;
		pointer-events: none;
	}

	.frame {
		position: absolute;
		top: 50%;
		left: 50%;
		translate: -50% -50%;
	}
</style>
