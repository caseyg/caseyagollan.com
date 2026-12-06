<script lang="ts" module>
	/** Room kept clear at the top of the window, where the pinned nav sits. */
	const HEAD = 72;

	/**
	 * For the element a chart hangs its tip in: the tip sits above what it names, and goes
	 * `below` (a class the chart styles) when there is no room above. `at` is what it names.
	 */
	export function roomAbove(node: HTMLElement, _at?: unknown) {
		const fit = () => {
			node.classList.remove('below');
			node.classList.toggle('below', node.getBoundingClientRect().top < HEAD);
		};
		fit();
		return { update: fit };
	}
</script>

<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Item {
		/** An emoji before the words. */
		icon?: string;
		text: string;
	}

	interface Props {
		/** What is pointed at: "March 2024". */
		title: string;
		/** Figures under the title, as the chart words them. */
		children?: Snippet;
		/** What the figures count, by name: a few post titles. */
		items?: Item[];
		/** How many more there are than the items named. */
		more?: number;
	}

	let { title, children, items = [], more = 0 }: Props = $props();
</script>

<!-- What a chart says about the bar or mark pointed at: its name, its figures, and the things behind them by name. The chart places it. -->
<div class="chart-tip" aria-live="polite">
	<strong>{title}</strong>
	{@render children?.()}
	{#if items.length}
		<ul>
			{#each items as item, index (index)}
				<li>{#if item.icon}<span class="icon" aria-hidden="true">{item.icon}</span>{/if}<span class="text">{item.text}</span></li>
			{/each}
		</ul>
	{/if}
	{#if more > 0}<span class="more">{items.length ? '+' : ''}{more.toLocaleString('en-US')} {items.length ? 'more' : more === 1 ? 'post' : 'posts'}</span>{/if}
</div>

<style>
	.chart-tip {
		display: grid;
		gap: 2px;
		width: max-content;
		max-width: min(22rem, 80vw);
		padding: var(--space-2) var(--space-3);
		border: 1px solid var(--border);
		border-radius: var(--radius-md);
		background: var(--bg-primary);
		color: var(--text-secondary);
		font-size: var(--fs-xs);
		font-weight: var(--fw-regular);
		line-height: var(--lh-snug);
		text-align: start;
		pointer-events: none;
	}

	strong {
		color: var(--text-primary);
		font-weight: var(--fw-medium);
	}

	ul {
		display: grid;
		gap: 2px;
		margin: var(--space-1) 0 0;
		padding: var(--space-1) 0 0;
		border-top: 1px solid var(--border-subtle);
		list-style: none;
	}

	li {
		display: flex;
		gap: var(--space-2);
		min-width: 0;
	}

	.icon {
		flex: none;
	}

	.text {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.more {
		color: var(--text-muted);
	}
</style>
