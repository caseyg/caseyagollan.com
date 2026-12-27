<script lang="ts">
	import type { SeriesPlace } from '$lib/tag-outline';
	import TagSeries from './TagSeries.svelte';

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
	<nav class="series-sidebar" aria-label="#{one.tag}">
		<p class="where"><a href={one.href}>#{one.tag}</a> <span class="place">{one.place} of {one.count}</span></p>
		<TagSeries lines={one.lines} label="Outline of #{one.tag}" {current} />
	</nav>
{/each}

<style>
	.series-sidebar {
		display: grid;
		gap: var(--space-3);
		font-size: var(--fs-sm);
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
</style>
