<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		/** Names the bar for assistive technology, such as “Version history”. */
		label: string;
		class?: string;
		children: Snippet;
	}

	let { label, class: className = '', children }: Props = $props();
</script>

<!--
	The shell of a bar for scrubbing through something along a `Slider`: versions of a post, years of
	posts. Drawn as the site's floating bars are, but a group rather than a toolbar, so the slider
	keeps its arrow keys. It takes the width it is given; where it floats is its owner's to say.
-->
<div class="scrubber-bar {className}" role="group" aria-label={label}>{@render children()}</div>

<style>
	.scrubber-bar {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		box-sizing: border-box;
		width: 100%;
		min-height: var(--floating-bar-height);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}
</style>
