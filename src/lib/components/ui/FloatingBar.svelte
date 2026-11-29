<script lang="ts">
	import { setContext, type Snippet } from 'svelte';
	import { Toolbar } from '@ui-sdk/svelte/toolbar';

	interface Props {
		/** Names the bar for assistive technology, such as “Tools”. */
		label: string;
		/** Smaller buttons close together, for a bar tucked in a corner. */
		size?: 'sm' | 'md';
		class?: string;
		children: Snippet;
	}

	let { label, size = 'md', class: className = '', children }: Props = $props();

	// Buttons inside join the toolbar: one tab stop, with arrow keys between them.
	setContext('ui:toolbar', true);
</script>

<!--
	A bar of controls floating over a canvas: gray, one row, a hairline round it. `Button`s and
	`ActionMenu`s inside join its arrow keys. Break it into groups with `<span class="floating-bar-divider">`.
-->
<Toolbar class="floating-bar floating-bar--{size} {className}" aria-label={label}>
	{@render children()}
</Toolbar>

<style>
	:global(.floating-bar) {
		display: flex;
		align-items: center;
		gap: 2px;
		width: max-content;
		max-width: 100%;
		padding: var(--space-1);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		box-shadow: 0 6px 24px rgb(0 0 0 / 0.18);
		font-size: var(--fs-sm);
		overflow-x: auto;
		scrollbar-width: none;
	}

	:global(.floating-bar--sm) {
		box-shadow: 0 3px 12px rgb(0 0 0 / 0.14);
	}

	:global(.floating-bar > *) {
		flex: none;
	}

	:global(.floating-bar-divider) {
		flex: none;
		width: 1px;
		height: 1.25rem;
		margin: 0 var(--space-1);
		background: var(--border);
	}
</style>
