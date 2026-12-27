<script lang="ts">
	import { Button, HillSpark } from '$lib/components/ui';
	import { hasDrafts, seriesHill, type HillPlaces } from '$lib/series-hill';
	import { sameRef } from '$lib/tag-outline';
	import SeriesProgress from './SeriesProgress.svelte';
	import type { ShelfSeries } from './SeriesShelf.svelte';
	import TagSeries from './TagSeries.svelte';

	interface Props {
		series: ShelfSeries;
		/** The drafts' places on the hill, given instead of read, as in stories. */
		places?: HillPlaces;
	}

	let { series, places: given }: Props = $props();

	/** A longer outline starts with this many lines, so one series can't stretch its whole row. */
	const LINES = 6;
	const uid = $props.id();
	let open = $state(false);
	const long = $derived(series.lines.length > LINES + 1);
	const lines = $derived(long && !open ? series.lines.slice(0, LINES) : series.lines);

	let read = $state<HillPlaces>();
	const drafts = $derived(hasDrafts(series.lines));
	$effect(() => {
		if (!given && drafts) void seriesHill(series.name).then((hill) => (read = hill.places));
	});
	const places = $derived(given ?? read);
	const xs = $derived(series.lines.flatMap((line) => (line.draft && !line.related ? (places?.get(sameRef(line.ref)) ?? []) : [])));
</script>

<!-- A series on /tags: how far it has come, its outline, and where its drafts stand on the hill. -->
<article class="series-card" aria-labelledby="{uid}-name">
	<div class="head">
		<h3 id="{uid}-name"><a href={series.href}>#{series.name}</a></h3>
		<SeriesProgress progress={series.progress} />
	</div>
	{#if series.summary}<p class="summary">{series.summary}</p>{/if}
	<div class="outline" id="{uid}-outline"><TagSeries {lines} label="Outline of #{series.name}" tag={series.name} places={given} /></div>
	{#if long}
		<Button variant="quiet" size="sm" class="series-card-more" aria-expanded={open} aria-controls="{uid}-outline" onclick={() => (open = !open)}>{open ? 'Less' : `${series.lines.length - LINES} more`}</Button>
	{/if}
	<!-- Drawn from the start, its dots landing when they are read, so nothing moves. -->
	{#if drafts}<p class="hill">Drafts <HillSpark {xs} /></p>{/if}
</article>

<style>
	.series-card {
		display: flex;
		flex-direction: column;
		align-items: flex-start;
		gap: var(--space-2);
		min-width: 0;
		padding: var(--space-4);
		border-radius: var(--radius-md);
		background: var(--surface-1);
		font-size: var(--fs-sm);
	}

	.head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		column-gap: var(--space-3);
	}

	h3 {
		margin: 0;
		font-size: var(--fs-xl);
		font-weight: var(--fw-regular);
		line-height: var(--lh-snug);
		overflow-wrap: anywhere;
	}

	h3 a {
		color: var(--text-primary);
		text-decoration: none;
	}

	h3 a:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.summary {
		margin: 0;
		color: var(--text-secondary);
		line-height: var(--lh-snug);
	}

	.outline {
		width: 100%;
		margin-block: var(--space-1);
	}

	.hill {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		margin: auto 0 0;
		padding-block-start: var(--space-2);
		border-block-start: 1px solid var(--border-subtle);
		color: var(--text-muted);
		font-size: var(--fs-xs);
	}
</style>
