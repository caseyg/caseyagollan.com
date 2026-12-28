<script module lang="ts">
	import type { AwaitedCaption } from '$lib/video-post';

	/** Words on their way into the text, shown as they are written and no part of it yet. */
	export interface Streaming {
		/** What has been heard of a paragraph still being said: it goes at the end of the text. */
		heard?: string;
		/** The caption a model is writing, under the room of its picture. */
		caption?: AwaitedCaption;
	}
</script>

<script lang="ts">
	import { opening } from '$lib/video-post';
	import StreamedMarkdown from '$lib/components/ui/StreamedMarkdown.svelte';
	import type { ImageSize } from '$lib/image-size';
	import { besideAlign } from '$lib/video-layout';

	interface Props {
		streaming: Streaming;
		/** The text as written, which may already hold what was heard. */
		text: string;
		/** The shape of the picture each paragraph gets, and whether it goes beside it. */
		shape?: ImageSize;
		beside?: boolean;
		/** The paragraph in whose room the picture of a moment goes. */
		roomOf: (at: number) => HTMLElement | undefined;
	}

	let { streaming, text, shape, beside = false, roomOf }: Props = $props();

	// The paragraph reaches the text a moment before the job says it is no longer waiting for the rest of it.
	const plain = (markdown: string) => opening(markdown.replace(/\\(?=[^\w\s])/g, '')).slice(0, 40);
	const heard = $derived.by(() => {
		const starts = streaming.heard && plain(streaming.heard);
		return starts && !text.split('\n').some(line => plain(line).startsWith(starts)) ? streaming.heard : undefined;
	});

	let line = $state<HTMLElement>();
	let place = $state<{ top: number; left: number; width: number }>();
	/** Where the room's picture ends, which is where its caption will stand. */
	function measure() {
		const caption = streaming.caption, room = caption && roomOf(caption.at);
		if (!room?.classList.contains('awaits-picture')) { place = undefined; return; }
		const { offsetTop: top, offsetLeft: left, offsetWidth: width, offsetHeight: height } = room;
		const px = (value: string) => Number.parseFloat(value) || 0;
		if (room.classList.contains('beside')) {
			const picture = getComputedStyle(room, '::before'), floats = picture.float === 'right';
			place = { top: top + (floats ? px(picture.marginTop) : 0) + px(picture.height), left: floats ? left + width - px(picture.width) : left, width: floats ? px(picture.width) : width };
		} else place = { top: top + height - px(getComputedStyle(room).paddingBottom), left, width };
	}
	$effect(() => {
		// Again when the text changes, as the picture itself takes the room.
		void streaming.caption, void text;
		measure();
		const caption = streaming.caption, room = caption && roomOf(caption.at);
		if (!line || !room) return;
		// A caption longer than the room allows for makes it.
		const size = new ResizeObserver(() => { if (line) room.style.setProperty('--caption-height', `${line.offsetHeight}px`); measure(); });
		size.observe(line);
		if (room.parentElement) size.observe(room.parentElement);
		return () => { size.disconnect(); room.style.removeProperty('--caption-height'); };
	});
</script>

{#if heard}
	<!-- Set as the paragraph it will be, with its picture's room, so nothing moves when it is. -->
	<div class="prose heard">
		<p class={shape && ['awaits-picture', beside && 'beside', beside && besideAlign(shape) === 'narrow' && 'narrow']} style:--awaited-shape={shape && `${shape.width} / ${shape.height}`}><StreamedMarkdown content={heard} inline /></p>
	</div>
{/if}
{#if streaming.caption}
	<div class="caption" hidden={!place} bind:this={line} style:top="{place?.top}px" style:left="{place?.left}px" style:width="{place?.width}px">
		<svelte:element this={'ai'} by={streaming.caption.by}><StreamedMarkdown content={streaming.caption.text} inline /></svelte:element>
	</div>
{/if}

<style>
	/* The space between is the one the block before it leaves. */
	.heard p {
		margin-top: 0;
	}

	.caption {
		position: absolute;
		padding-top: var(--space-2);
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		pointer-events: none;
	}
</style>
