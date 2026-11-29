<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** Where the clipping's picture is served from (`clippingSrc`). */
		src: string;
		/** The words it shows, for anyone who can't see the picture. */
		alt: string;
		/** What stands in until the picture has arrived, and for good when it can't be taken: the quote as plain text. */
		fallback?: Snippet;
		class?: string;
	}

	let { src, alt, fallback, class: className = '' }: Props = $props();

	let arrived = $state<'waiting' | 'ready' | 'failed'>('waiting');
	$effect(() => {
		void src;
		arrived = 'waiting';
	});

	/** A picture the browser already holds shows at once. */
	function held(img: HTMLImageElement) {
		if (img.complete && img.naturalWidth) arrived = 'ready';
	}
</script>

<!-- A quote as its page prints it: a picture of the words, cut to their shape, and nothing around it. -->
<figure class="clipping clipping--{arrived} {className}">
	{#if arrived !== 'failed'}
		<img class="clipping-picture" {src} {alt} decoding="async" draggable="false" use:held onload={() => (arrived = 'ready')} onerror={() => (arrived = 'failed')} />
	{/if}
	{#if arrived !== 'ready' && fallback}{@render fallback()}{/if}
</figure>

<style>
	.clipping {
		position: relative;
		width: 100%;
		height: 100%;
		margin: 0;
	}

	/* The picture keeps its shape and sits in the block's top-left corner, where its first word is. */
	.clipping-picture {
		display: block;
		width: 100%;
		height: 100%;
		object-fit: contain;
		object-position: left top;
	}

	/* Until it has arrived it takes no room, so the plain quote shows in its place. */
	.clipping--waiting .clipping-picture {
		position: absolute;
		inset: 0;
		opacity: 0;
		pointer-events: none;
	}
</style>
