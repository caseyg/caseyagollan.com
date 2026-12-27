<script lang="ts">
	import type { HillPlaces } from '$lib/series-hill';
	import SeriesCard from './SeriesCard.svelte';
	import type { ShelfSeries } from './SeriesShelf.svelte';

	interface Props {
		series: ShelfSeries[];
		/** The drafts' places on the hill, given instead of read, as in stories. */
		places?: HillPlaces;
	}

	let { series, places }: Props = $props();
</script>

<!-- The shelf at the top of /tags: every series as a card, as many across as fit. -->
{#if series.length}
	<section id="series" aria-labelledby="series-cards-heading">
		<h2 id="series-cards-heading" class="visually-hidden">Series</h2>
		<ul>
			{#each series as one (one.href)}<li><SeriesCard series={one} {places} /></li>{/each}
		</ul>
	</section>
{/if}

<style>
	/* The Series tile on /posts lands here, clear of the navigation. */
	section {
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	ul {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr));
		gap: var(--space-4);
		margin: 0 0 var(--space-7);
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		min-width: 0;
	}
</style>
