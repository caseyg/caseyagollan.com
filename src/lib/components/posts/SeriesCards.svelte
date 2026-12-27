<script lang="ts">
	import { Button } from '$lib/components/ui';
	import type { HillPlaces } from '$lib/series-hill';
	import SeriesCard from './SeriesCard.svelte';
	import type { ShelfSeries } from './SeriesShelf.svelte';

	interface Props {
		series: ShelfSeries[];
		/** Series kept behind "Show more". */
		more?: ShelfSeries[];
		/** The drafts' places on the hill, given instead of read, as in stories. */
		places?: HillPlaces;
	}

	let { series, more = [], places }: Props = $props();

	const uid = $props.id();
	let open = $state(false);
	const shown = $derived(open ? [...series, ...more] : series);
</script>

<!-- The shelf at the top of /tags: every series as a card, as many across as fit. -->
{#if series.length || more.length}
	<section id="series" aria-labelledby="series-cards-heading">
		<h2 id="series-cards-heading" class="visually-hidden">Series</h2>
		<ul id="{uid}-cards">
			{#each shown as one (one.href)}<li><SeriesCard series={one} {places} /></li>{/each}
		</ul>
		{#if more.length}
			<Button size="sm" aria-expanded={open} aria-controls="{uid}-cards" onclick={() => (open = !open)}>{open ? 'Show less' : `Show ${more.length} more`}</Button>
		{/if}
	</section>
{/if}

<style>
	/* The Series tile on /posts lands here, clear of the navigation. */
	section {
		display: grid;
		justify-items: start;
		gap: var(--space-4);
		margin-block-end: var(--space-7);
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	ul {
		display: grid;
		width: 100%;
		grid-template-columns: repeat(auto-fill, minmax(min(17rem, 100%), 1fr));
		gap: var(--space-4);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		display: grid;
		min-width: 0;
	}
</style>
