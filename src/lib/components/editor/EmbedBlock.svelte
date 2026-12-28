<script lang="ts">
	import { onMount } from 'svelte';
	import type { NodeKey } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { playerAddress, type EmbeddedVideo } from '$lib/embedded-video';
	import TIMELINES from '$lib/data/timelens.json';
	import Button from '$lib/components/ui/Button.svelte';
	import VideoEmbed from '$lib/components/ui/VideoEmbed.svelte';
	import { $removeBlock as removeBlock, registerBlock, selectBlock } from './block-selection';

	/** The rich editor's view of an EmbedNode: the player as the post shows it, with its timeline where the site has one. */
	let { nodeKey, video }: { nodeKey: NodeKey; video?: EmbeddedVideo } = $props();

	const editor = getEditor();
	const timelines: Record<string, string> = TIMELINES;
	let block: HTMLElement | undefined = $state();
	let selected = $state(false);
	const remove = () => { editor.update(() => removeBlock(nodeKey)); editor.focus(); };

	/** A press inside a player is its own page's, and all this one sees of it is the focus going there. */
	function left() {
		if (document.activeElement instanceof HTMLIFrameElement && block?.contains(document.activeElement)) selectBlock(editor, nodeKey);
	}

	onMount(() => registerBlock(editor, nodeKey, {
		selected: now => { selected = now; },
		press: (_event, target) => !target.closest('button'),
		remove
	}));
</script>

<svelte:window onblur={left} />

{#if video}
	<div class="embed-block" class:selected bind:this={block} contenteditable="false">
		<VideoEmbed {video} timeline={timelines[playerAddress(video)]} />
		<div class="controls"><Button size="sm" variant="icon" icon="trash" label="Remove video" onclick={remove} /></div>
	</div>
{/if}

<style>
	/* The editor's text keeps its spaces, which would otherwise add a line between the player and its strip. */
	.embed-block {
		position: relative;
		white-space: normal;
	}

	/* The room a picture has. It sits alone in its block, where the text's last-child rule would take that away. */
	:global(.md-embed) > .embed-block {
		margin: 1.5em 0;
	}

	:global(.md-embed:first-child) > .embed-block {
		margin-top: 0;
	}

	:global(.md-embed:last-child) > .embed-block {
		margin-bottom: 0;
	}

	.selected :global(.embed-video) {
		outline: 2px solid var(--text-primary);
		outline-offset: 2px;
	}

	/* On the player's top corner, as a picture's are, while it is pointed at or selected. */
	.controls {
		position: absolute;
		top: var(--space-2);
		right: var(--space-2);
		z-index: var(--z-menu);
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		opacity: 0;
	}

	.embed-block:hover .controls,
	.controls:focus-within,
	.selected .controls {
		opacity: 1;
	}

	/* A finger points at nothing until it presses. */
	@media (hover: none) {
		.controls {
			opacity: 1;
		}
	}
</style>
