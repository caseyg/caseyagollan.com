<script lang="ts">
	import type { SeriesPlace } from '$lib/tag-outline';

	interface Props {
		/** Each series the post is part of. */
		series: SeriesPlace[];
	}

	let { series }: Props = $props();
</script>

<!-- At the end of a post in a series (a tag's outline): which series, where in it, and the published posts on either side. -->
{#each series as one (one.href)}
	<nav class="series-nav" aria-label="#{one.tag}">
		<p class="where"><a href={one.href}>#{one.tag}</a> <span class="place">{one.place} of {one.count}</span></p>
		<div class="steps">
			{#if one.previous}<a class="step previous" rel="prev" href={one.previous.href}><span class="arrow" aria-hidden="true">←</span> <span class="title">{one.previous.title}</span></a>{/if}
			{#if one.next}<a class="step next" rel="next" href={one.next.href}><span class="title">{one.next.title}</span> <span class="arrow" aria-hidden="true">→</span></a>{/if}
		</div>
	</nav>
{/each}

<style>
	.series-nav {
		display: grid;
		gap: var(--space-2);
		margin-block: var(--space-6) var(--space-4);
		padding-block-start: var(--space-3);
		border-top: 1px solid var(--border);
	}

	.where {
		margin: 0;
		color: var(--text-secondary);
	}

	.where a {
		color: inherit;
	}

	.place {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.steps {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-3);
	}

	.step {
		display: flex;
		gap: var(--space-2);
		align-items: baseline;
		color: var(--text-primary);
		text-decoration: none;
	}

	.step:hover .title {
		text-decoration: underline;
	}

	.next {
		grid-column: 2;
		justify-content: end;
		text-align: end;
	}

	.arrow {
		color: var(--text-muted);
	}
</style>
