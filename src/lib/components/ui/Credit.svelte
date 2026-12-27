<script lang="ts">
	import type { Snippet } from 'svelte';

	let { children }: { children: Snippet } = $props();
</script>

<!-- A line at the foot of a page that says what it owes to: who or what it was inspired by, with links. -->
<p class="credit">{@render children()}</p>

<style>
	.credit {
		margin: var(--space-7) 0 0;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.credit :global(a) {
		color: inherit;
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.credit :global(a:hover),
	.credit :global(a:focus-visible) {
		color: var(--text-primary);
	}
</style>
