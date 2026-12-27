<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		href: string;
		/** What the tile leads to: "Photos". */
		label: string;
		/** An emoji before the label. */
		icon?: string;
		/** How many there are, after the label. */
		count?: number;
		/** What `count` counts, for assistive technology: "photos". Give a count only where the label says what is counted. */
		unit?: string;
		/** A small picture of what is there, above the label. Decoration: the label and count say it. */
		children?: Snippet;
	}

	let { href, label, icon, count, unit, children }: Props = $props();
</script>

<!-- A way into another page, drawn as a small card: a glimpse of what is there over its name and how much of it there is. The whole card is the link. -->
<a class="link-tile" {href}>
	{#if children}<span class="glimpse" aria-hidden="true">{@render children()}</span>{/if}
	<span class="foot">
		<span class="name">{#if icon}<span class="icon" aria-hidden="true">{icon}</span>{/if}{label}</span>
		{#if count !== undefined}<span class="count">{count.toLocaleString('en-US')}{#if unit}<span class="visually-hidden"> {unit}</span>{/if}</span>{/if}
	</span>
</a>

<style>
	.link-tile {
		display: flex;
		flex-direction: column;
		gap: var(--space-2);
		box-sizing: border-box;
		min-width: 0;
		height: 100%;
		padding: var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		color: var(--text-primary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
		text-decoration: none;
		transition:
			background-color var(--duration) var(--ease-out),
			border-color var(--duration) var(--ease-out),
			scale var(--duration) var(--ease-out);
	}

	@media (hover: hover) and (pointer: fine) {
		.link-tile:hover {
			border-color: var(--border-strong);
			background: var(--surface-1);
		}
	}

	.link-tile:active {
		scale: 0.98;
	}

	.link-tile:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	.glimpse {
		display: block;
		flex: 1 1 auto;
		height: var(--link-tile-glimpse, 3.25rem);
		min-height: 0;
		overflow: hidden;
	}

	.foot {
		display: flex;
		align-items: baseline;
		justify-content: space-between;
		gap: var(--space-2);
		white-space: nowrap;
	}

	.name {
		overflow: hidden;
		font-weight: var(--fw-medium);
		text-overflow: ellipsis;
	}

	.icon {
		margin-inline-end: 0.4em;
	}

	.count {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
	}

	@media (prefers-reduced-motion: reduce) {
		.link-tile {
			transition: none;
		}
	}
</style>
