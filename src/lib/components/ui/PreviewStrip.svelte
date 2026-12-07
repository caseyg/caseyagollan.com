<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** Accessible name for the row. */
		label?: string;
		children: Snippet;
	}

	let { label, children }: Props = $props();
</script>

<!-- A single row of small previews that scrolls sideways, such as thumbnails or tiny post cards. -->
<div class="preview-strip" role="group" aria-label={label}>
	{@render children()}
</div>

<style>
	.preview-strip {
		display: flex;
		align-items: stretch;
		gap: var(--space-2);
		min-width: 0;
		padding: 2px 0 var(--space-2);
		overflow-x: auto;
		overscroll-behavior-x: contain;
		scroll-snap-type: x proximity;
		scroll-padding-inline: var(--space-1);
		scrollbar-width: thin;
		scrollbar-color: var(--surface-3) transparent;
	}
	.preview-strip > :global(*) { flex: none; scroll-snap-align: start; }
</style>
