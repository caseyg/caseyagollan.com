<script lang="ts">
	import type { SeriesPlace } from '$lib/tag-outline';
	import TagSeries from './TagSeries.svelte';
	import SeriesDots from './SeriesDots.svelte';

	interface Props {
		/** Each series the post is part of. */
		series: SeriesPlace[];
		/** The post being read, marked in each outline. */
		current: string;
	}

	let { series, current }: Props = $props();
</script>

<!-- Beside a post in a series: each whole outline, the post being read marked in it. -->
{#each series as one (one.href)}
	<nav class="series-sidebar" aria-label="Series #{one.tag}">
		<p class="kind">Series</p>
		<div class="where"><a href={one.href}>#{one.tag}</a> <SeriesDots lines={one.lines} tag={one.tag} {current} /> <span class="place">{one.place} of {one.count}</span></div>
		<TagSeries lines={one.lines} label="Outline of #{one.tag}" {current} tag={one.tag} />
	</nav>
{/each}

<style>
	.series-sidebar {
		display: grid;
		gap: var(--space-3);
		font-size: var(--fs-sm);
	}

	.kind {
		margin: 0 0 calc(-1 * var(--space-2));
		color: var(--text-muted);
		font-size: var(--fs-xs);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.where {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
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
</style>
