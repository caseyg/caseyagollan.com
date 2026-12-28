<script lang="ts">
	import { tick, type Snippet } from 'svelte';
	import { MediaQuery } from 'svelte/reactivity';
	import Icon from './Icon.svelte';

	interface Props {
		/** Names the section: its title carries it, so a link (`#id`) or `FoldIndex` can go there. */
		id: string;
		title: string;
		/** The one figure that says the most, shown beside the title while the section is folded. */
		figure?: string;
		level?: 2 | 3;
		/** Unfolded, where sections fold at all: on a narrow page. */
		open?: boolean;
		children: Snippet;
	}

	let { id, title, figure, level = 2, open = $bindable(), children }: Props = $props();

	// A link to the section (`#id`) unfolds it.
	$effect(() => {
		const read = async () => {
			if (location.hash !== `#${id}`) return;
			open = true;
			// It had no height when the browser went to it: go again now that it does.
			await tick();
			document.getElementById(id)?.scrollIntoView({ block: 'start' });
		};
		read();
		window.addEventListener('hashchange', read);
		return () => window.removeEventListener('hashchange', read);
	});

	// The layout is CSS alone, so the built page is right before any script runs; this only tells assistive technology which it is.
	const wide = new MediaQuery('(min-width: 64rem)', false);
</script>

<!--
	A section that folds to one row on a narrow page: its title, its headline figure, and a mark to
	unfold it in place. On a wide page it is always open, a card with its title over it, and the rows
	are a `FoldIndex` beside the cards instead.
-->
<section class="fold" class:open={!!open} aria-labelledby={id}>
	<svelte:element this={`h${level}`} class="head">
		<button type="button" class="row" aria-expanded={wide.current || !!open} aria-controls="{id}-body" tabindex={wide.current ? -1 : undefined} onclick={() => { if (!wide.current) open = !open; }}>
			<span class="title" {id}>{title}</span>
			{#if figure}<span class="figure">{figure}</span>{/if}
			<span class="mark" aria-hidden="true"><Icon name="chevron" size={12} /></span>
		</button>
	</svelte:element>
	<div class="body" id="{id}-body">{@render children()}</div>
</section>

<style>
	.fold {
		min-width: 0;
		border-top: 1px solid var(--border);
	}

	.head {
		margin: 0;
		font: inherit;
	}

	.row {
		display: flex;
		align-items: baseline;
		gap: var(--space-3);
		width: 100%;
		min-height: 2.75rem;
		padding: var(--space-3) 0;
		border: 0;
		background: none;
		color: var(--text-primary);
		font: inherit;
		text-align: start;
		cursor: pointer;
	}

	.title {
		flex: 1 1 auto;
		min-width: 0;
		font-size: var(--fs-md);
		font-weight: var(--fw-medium);
		/* Clear of the pinned navigation when a link goes here. */
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	.figure {
		flex: 0 1 auto;
		min-width: 0;
		overflow: hidden;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
		text-align: end;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.mark {
		flex: none;
		color: var(--text-muted);
		/* The mark points down as drawn: aside while folded. */
		rotate: -90deg;
		transition: rotate 120ms;
	}

	.open .mark {
		rotate: 0deg;
	}

	.body {
		display: none;
		gap: var(--space-4);
		align-content: start;
		padding-bottom: var(--space-5);
	}

	.open .body {
		display: grid;
		grid-template-columns: minmax(0, 1fr);
	}

	@media (min-width: 64rem) {
		.fold {
			padding-top: var(--space-5);
		}

		.row {
			min-height: 0;
			padding: 0 0 var(--space-4);
			cursor: default;
			pointer-events: none;
			user-select: text;
		}

		.title {
			font-size: var(--fs-lg);
		}

		.figure,
		.mark {
			display: none;
		}

		/* What a section holds sits side by side where there is room for it. */
		.body {
			display: grid;
			grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
			gap: var(--space-5) var(--space-7);
			padding-bottom: var(--space-6);
		}
	}

	@media print {
		.body {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.mark {
			transition: none;
		}
	}
</style>
