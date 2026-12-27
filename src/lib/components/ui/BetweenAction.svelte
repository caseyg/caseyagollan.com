<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from './Button.svelte';
	import Icon from './Icon.svelte';

	interface Props {
		onclick: () => void;
		/** What it does to everything above it. */
		children: Snippet;
	}

	let { onclick, children }: Props = $props();
</script>

<!--
	The blank room between two items of a list, holding a button that acts on all those above it.
	The button shows while the room is pointed at or the button has focus; where nothing can hover
	it always shows, quietly, so a tap never lands on something unseen.
-->
<div class="between">
	<Button size="sm" class="between-action" {onclick}>{@render children()}<Icon name="send" size={14} /></Button>
</div>

<style>
	.between {
		position: relative;
		display: grid;
		place-items: center;
		height: var(--space-6);
	}

	.between :global(.between-action) {
		position: absolute;
		z-index: 1;
		border-color: var(--text-primary);
		background: var(--bg-primary);
		opacity: 0;
		transition: opacity var(--duration) var(--ease);
	}

	.between:is(:hover, :focus-within) :global(.between-action) {
		opacity: 1;
	}

	@media (hover: none) {
		.between {
			height: auto;
			padding: var(--space-2) 0;
		}

		.between :global(.between-action) {
			position: static;
			border-color: transparent;
			opacity: 1;
		}
	}
</style>
