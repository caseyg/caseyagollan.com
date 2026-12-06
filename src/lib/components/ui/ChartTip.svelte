<script lang="ts" module>
	/** Room kept clear at the top of the window, where the pinned nav sits. */
	const HEAD = 72;

	/** Room kept between a tip and the sides of the window. */
	const EDGE = 8;

	/**
	 * For the element a chart hangs its tip in, to keep the tip inside the page: it sits above what
	 * it names and goes `below` (a class the chart styles) when there is no room above, and it is
	 * moved sideways by as much as it would otherwise pass a side of the window. `at` is what it names.
	 */
	export function roomAbove(node: HTMLElement, _at?: unknown) {
		const fit = () => {
			node.classList.remove('below');
			node.style.translate = '';
			const box = node.getBoundingClientRect();
			node.classList.toggle('below', box.top < HEAD);
			const width = document.documentElement.clientWidth;
			const over = Math.max(0, box.right - (width - EDGE));
			const by = box.left - over < EDGE ? EDGE - box.left : -over;
			if (by) node.style.translate = `${by}px 0`;
		};
		fit();
		window.addEventListener('resize', fit);
		return { update: fit, destroy: () => window.removeEventListener('resize', fit) };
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
		/** Several lists, each under a figure of its own; `figure` draws the figure of the list at that place. */
		groups?: { items: Item[]; more: number }[];
		figure?: Snippet<[number]>;
		/** What the figures count, by name: a few post titles. */
		items?: Item[];
		/** How many more there are than the items named. */
		more?: number;
	}

	let { title, children, groups, figure, items = [], more = 0 }: Props = $props();
</script>

<!-- What a chart says about the bar or mark pointed at: its name, its figures, and the things behind them by name. The chart places it. -->
<div class="chart-tip" aria-live="polite">
	<strong>{title}</strong>
	{@render children?.()}
	{#if groups}
		{#each groups as group, at (at)}
			<div class="group">
				{@render figure?.(at)}
				{@render list(group.items)}
				<!-- The figure already counts a list that names nothing. -->
				{#if group.items.length && group.more > 0}<span class="more">+{group.more.toLocaleString('en-US')} more</span>{/if}
			</div>
		{/each}
	{:else}
		{@render list(items, true)}
		{#if more > 0}<span class="more">{items.length ? '+' : ''}{more.toLocaleString('en-US')} {items.length ? 'more' : more === 1 ? 'post' : 'posts'}</span>{/if}
	{/if}
</div>

{#snippet list(named: Item[], ruled = false)}
	{#if named.length}
		<ul class:ruled>
			{#each named as item, index (index)}
				<li>{#if item.icon}<span class="icon" aria-hidden="true">{item.icon}</span>{/if}<span class="text">{item.text}</span></li>
			{/each}
		</ul>
	{/if}
{/snippet}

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
		margin: 0;
		padding: 0;
		list-style: none;
	}

	ul.ruled {
		margin-top: var(--space-1);
		padding-top: var(--space-1);
		border-top: 1px solid var(--border-subtle);
	}

	.group {
		display: grid;
		gap: 2px;
	}

	.group + .group {
		margin-top: var(--space-1);
		padding-top: var(--space-1);
		border-top: 1px solid var(--border-subtle);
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
