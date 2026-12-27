<script lang="ts">
	import type { Snippet } from 'svelte';
	import Icon from './Icon.svelte';

	interface Props {
		/** Renders a link when set, a button when `onclick` is set, otherwise a span. */
		href?: string;
		/** `ghost` sits in running metadata; `soft` is a standalone tag. */
		variant?: 'ghost' | 'soft';
		size?: 'xs' | 'sm';
		active?: boolean;
		/** What a proposed change does to it, as in a diff: a colour and a sign, and struck through when removed. */
		change?: 'added' | 'changed' | 'removed';
		class?: string;
		children: Snippet;
		[key: string]: unknown;
	}

	let { href, variant = 'ghost', size = 'xs', active = false, change, class: className = '', children, ...rest }: Props = $props();

	const SIGN = { added: 'plus', changed: 'pencil', removed: 'line-plain' } as const;
	const tag = $derived(href ? 'a' : rest.onclick ? 'button' : 'span');
</script>

<svelte:element
	this={tag}
	{href}
	type={tag === 'button' ? 'button' : undefined}
	class="chip chip--{variant} chip--{size} {change ? `chip--${change}` : ''} {className}"
	class:active
	class:interactive={tag !== 'span'}
	aria-current={active && tag === 'a' ? 'true' : undefined}
	{...rest}
>
	{#if change}<Icon name={SIGN[change]} size={12} /><span class="visually-hidden">{change}</span>{/if}
	{@render children()}
</svelte:element>

<style>
	.chip {
		display: inline-flex;
		align-items: center;
		gap: 0.3em;
		padding: var(--space-1) var(--space-2);
		border: 0;
		border-radius: var(--radius-sm);
		background: transparent;
		color: inherit;
		font: inherit;
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
		text-decoration: none;
		white-space: nowrap;
		transition: background var(--duration) var(--ease), color var(--duration) var(--ease);
	}

	.chip--sm {
		font-size: var(--fs-sm);
	}

	.chip.interactive {
		cursor: pointer;
	}

	.chip.interactive:hover {
		background: var(--surface-2);
		color: var(--text-primary);
	}

	/* In running metadata the current item stays text, a shade brighter; the page's trail already names it. */
	.chip--ghost.active {
		color: var(--text-primary);
	}

	.chip--soft {
		background: var(--surface-1);
		color: var(--text-primary);
	}

	.chip--soft.interactive:hover {
		background: var(--surface-3);
	}

	.chip--soft.active,
	.chip--soft.active:hover {
		background: var(--accent);
	}

	.chip--added,
	.chip--changed,
	.chip--removed {
		color: var(--text-primary);
	}

	.chip--added,
	.chip--added.interactive:hover {
		background: var(--diff-added);
	}

	.chip--changed,
	.chip--changed.interactive:hover {
		background: var(--diff-changed);
		color: var(--diff-changed-ink);
	}

	.chip--removed,
	.chip--removed.interactive:hover {
		background: var(--diff-removed);
		text-decoration: line-through;
	}

	.chip--added.interactive:hover,
	.chip--changed.interactive:hover,
	.chip--removed.interactive:hover {
		box-shadow: inset 0 0 0 1px var(--border-strong);
	}
</style>
