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
	interface Props {
		items: DotNavItem[];
		/** Names the dots for assistive technology. */
		label: string;
	}

	let { items, label }: Props = $props();
	const uid = $props.id();
</script>

<!-- Steps as dots that go somewhere: filled for done, hollow for to come, ringed for here; each with a tip on hover or focus. -->
<ol class="dot-nav" aria-label={label}>
	{#each items as item, index (item.key)}
		<li>
			{#if item.href && !item.current}
				<a class="dot" class:done={item.done} href={item.href} aria-describedby="{uid}-tip-{index}"><span class="visually-hidden">{item.label}</span></a>
			{:else}
				<button type="button" class="dot" class:done={item.done} class:current={item.current} aria-current={item.current ? 'page' : undefined} aria-describedby="{uid}-tip-{index}"><span class="visually-hidden">{item.label}</span></button>
			{/if}
			<span class="tip" role="tooltip" id="{uid}-tip-{index}"><span class="tip-label">{item.label}</span>{#if item.detail}<span class="tip-detail">{item.detail}</span>{/if}</span>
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
		position: relative;
		display: inline-flex;
	}

	/* A dot is small; its target isn't. */
	.dot {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		cursor: default;
		display: inline-grid;
		place-items: center;
		width: 14px;
		height: 18px;
		color: var(--text-primary);
		border-radius: var(--radius-sm);
		outline-offset: 1px;
	}

	.dot::before {
		content: '';
		width: 8px;
		height: 8px;
		border: 1.5px solid var(--text-muted);
		border-radius: 50%;
		box-sizing: border-box;
	}

	.dot.done::before {
		border-color: currentColor;
		background: currentColor;
	}

	.dot.current::before {
		box-shadow: 0 0 0 2px var(--bg-primary), 0 0 0 3.5px currentColor;
	}

	a.dot:hover::before {
		transform: scale(1.25);
	}

	.tip {
		position: absolute;
		z-index: 20;
		inset-block-start: calc(100% + 4px);
		inset-inline-start: 50%;
		translate: -50% 0;
		display: none;
		width: max-content;
		max-width: 16rem;
		padding: var(--space-1) var(--space-2);
		background: var(--bg-primary);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
		pointer-events: none;
	}

	li:hover > .tip,
	.dot:focus-visible + .tip,
	button.dot:focus + .tip {
		display: grid;
	}

	.tip-label {
		color: var(--text-primary);
	}

	.tip-detail {
		color: var(--text-muted);
	}
</style>
