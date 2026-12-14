<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon, { type IconName } from '$lib/components/ui/Icon.svelte';

	/**
	 * The one shape every post type's structured details are drawn in: a mark at the left (an icon, or a
	 * `badge` such as a calendar page), a title, and lines under it. `class` carries the microformat the
	 * card stands for (`p-checkin h-card`, `p-read-of h-cite`), so the card is also the nested object.
	 */
	interface Props {
		icon?: IconName;
		badge?: Snippet;
		/** A few words over the title saying what the post did: "Going", "Checked in at", "Finished reading". */
		kicker?: Snippet;
		title?: Snippet;
		children?: Snippet;
		class?: string;
	}

	let { icon, badge, kicker, title, children, class: className = '' }: Props = $props();
</script>

<div class="fact-card {className}">
	{#if badge}
		<div class="fact-mark">{@render badge()}</div>
	{:else if icon}
		<div class="fact-mark fact-icon" aria-hidden="true"><Icon name={icon} size={20} /></div>
	{/if}
	<div class="fact-body">
		{#if kicker}<p class="fact-kicker">{@render kicker()}</p>{/if}
		{#if title}<p class="fact-title">{@render title()}</p>{/if}
		{@render children?.()}
	</div>
</div>

<style>
	.fact-card {
		display: flex;
		gap: var(--space-3);
		align-items: flex-start;
		margin: var(--space-3) 0;
		padding: var(--space-3) var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		line-height: var(--lh-normal);
		overflow-wrap: anywhere;
	}

	.fact-mark {
		flex: none;
	}

	.fact-icon {
		display: grid;
		place-items: center;
		width: 2.5rem;
		height: 2.5rem;
		border-radius: var(--radius-md);
		background: var(--surface-1);
		color: var(--text-secondary);
	}

	.fact-body {
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		min-width: 0;
		flex: 1;
	}

	.fact-title {
		margin: 0;
		font-size: var(--fs-md);
		font-weight: var(--fw-semibold);
		line-height: var(--lh-snug);
		text-wrap: pretty;
	}

	.fact-kicker {
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-weight: var(--fw-medium);
		letter-spacing: var(--tracking-wide);
		text-transform: uppercase;
	}

	.fact-body :global(:is(p, ul, ol)) {
		margin: 0;
	}

	.fact-body :global(.fact-line) {
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.fact-card :global(a) {
		color: inherit;
		text-decoration-thickness: from-font;
		text-underline-offset: var(--underline-offset);
	}

	.fact-card :global(cite) {
		font-style: normal;
	}
</style>
