<script lang="ts" module>
	export interface DotNavItem {
		key: string;
		/** The dot's name, in its tip and for assistive technology. */
		label: string;
		/** A second line in its tip, such as a date. */
		detail?: string;
		/** Where the dot goes; without it the dot only shows its tip. */
		href?: string;
		/** Filled. */
		done?: boolean;
		/** The page being read, ringed. */
		current?: boolean;
	}
</script>

<script lang="ts">
	import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/svelte/tooltip';

	interface Props {
		items: DotNavItem[];
		/** Names the dots for assistive technology. */
		label: string;
		/** Dots open in a new tab, as beside something being written. */
		newTab?: boolean;
	}

	let { items, label, newTab = false }: Props = $props();
</script>

<!-- Steps as dots that go somewhere: filled for done, hollow for to come, ringed for here; each with a tip on hover or focus. -->
<ol class="dot-nav" aria-label={label}>
	{#each items as item (item.key)}
		{@const link = item.current ? undefined : item.href}
		<li>
			<!-- A dot that goes nowhere shows its tip on a tap too. -->
			<Tooltip type="label" delay={100} toggleable={!link}>
				<TooltipTrigger class="dot-nav-dot" data-done={item.done || undefined} aria-current={item.current ? 'page' : undefined}>
					{#snippet render({ props })}
						{#if link}<a {...props} href={link} target={newTab ? '_blank' : undefined}></a>{:else}<button {...props} type="button"></button>{/if}
					{/snippet}
				</TooltipTrigger>
				<TooltipContent class="dot-nav-tip" side="bottom" sideOffset={4} collisionPadding={8}>
					<span class="dot-nav-label">{item.label}</span>
					{#if item.detail}<span class="dot-nav-detail">{item.detail}</span>{/if}
				</TooltipContent>
			</Tooltip>
		</li>
	{/each}
</ol>

<style>
	.dot-nav {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 2px;
		margin: 0;
		padding: 0;
		list-style: none;
		vertical-align: 0.05em;
	}

	li {
		display: inline-flex;
	}

	/* A dot is small; its target isn't. */
	:global(.dot-nav-dot) {
		display: inline-grid;
		place-items: center;
		width: 14px;
		height: 18px;
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-primary);
		font: inherit;
		cursor: default;
	}

	:global(a.dot-nav-dot) {
		cursor: pointer;
	}

	:global(.dot-nav-dot)::before {
		content: '';
		width: 8px;
		height: 8px;
		border: 1.5px solid var(--text-muted);
		border-radius: 50%;
		box-sizing: border-box;
	}

	:global(.dot-nav-dot[data-done])::before {
		border-color: currentColor;
		background: currentColor;
	}

	:global(.dot-nav-dot[aria-current])::before {
		box-shadow: 0 0 0 2px var(--bg-primary), 0 0 0 3.5px currentColor;
	}

	:global(a.dot-nav-dot:hover)::before {
		scale: 1.25;
	}

	/* Closed tips are in the page as it was built, before the script that would hide them has run. */
	:global(.dot-nav-tip[data-closed]) {
		display: none;
	}

	:global(.dot-nav-tip) {
		box-sizing: border-box;
		max-width: min(16rem, var(--available-width, 16rem));
		margin: 0;
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: var(--fs-xs);
		font-weight: var(--fw-regular, 400);
		line-height: var(--lh-snug);
		box-shadow: 0 0.75rem 2rem rgb(0 0 0 / 0.3);
	}

	:global(.dot-nav-label),
	:global(.dot-nav-detail) {
		display: block;
	}

	:global(.dot-nav-detail) {
		color: var(--text-muted);
	}
</style>
