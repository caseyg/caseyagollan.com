<script lang="ts">
	import SeriesProgress from '$lib/components/posts/SeriesProgress.svelte';
	import { Button, SortableList } from '$lib/components/ui';
	import { arrangeSeries, withPlaces, type SeriesPlaces, type SeriesPlacing } from '$lib/series-places';
	import type { SeriesProgress as Progress } from '$lib/tag-outline';
	import { tagKey, tagSpeller, type TagTree } from '$lib/tag-tree';

	interface Props {
		/** The tags being edited, which hold the series' places. */
		value: TagTree;
		/** Every series, as the page was loaded. */
		series: { key: string; name: string; progress: Progress }[];
	}

	let { value = $bindable(), series }: Props = $props();

	/** The headings a series is dragged past. No tag's key starts with #. */
	const MORE = '#more', HIDDEN = '#hidden';

	// A tag renamed or merged below is its series here at once; one kept out of the menus is in no list of series.
	const rows = $derived.by(() => {
		const spell = tagSpeller(value);
		const named = new Map(series.map((one) => {
			const name = spell(one.name);
			return [tagKey(name), { ...one, key: tagKey(name), name }];
		}));
		return arrangeSeries([...named.values()].filter((one) => !value.hidden.includes(one.key)), value.series);
	});
	const byKey = $derived(new Map(rows.map((row) => [row.key, row])));
	const keys = (placing: SeriesPlacing) => rows.filter((row) => row.placing === placing).map((row) => row.key);
	const order = $derived([...keys('shown'), MORE, ...keys('more'), HIDDEN, ...keys('hidden')]);

	const place = (arranged: SeriesPlaces) => (value = { ...value, series: withPlaces(value.series, arranged) });

	function reorder(next: string[]) {
		const more = next.indexOf(MORE), hidden = next.indexOf(HIDDEN);
		place({ shown: next.slice(0, more), more: next.slice(more + 1, hidden), hidden: next.slice(hidden + 1) });
	}

	/** Out of the lists, or back at the end of those shown. */
	function toggle(key: string, hide: boolean) {
		const rest = (placing: SeriesPlacing) => keys(placing).filter((one) => one !== key);
		place({ shown: [...rest('shown'), ...(hide ? [] : [key])], more: rest('more'), hidden: [...rest('hidden'), ...(hide ? [key] : [])] });
	}
</script>

<!--
	The series in the order they are listed, dragged by their grips: past Show more, a series waits behind
	that button on /tags; past Hidden, it is in no list of series. Storybook `Site/SeriesArranger`.
-->
<div class="series-arranger" data-no-pull>
	<SortableList label="Series" {order} headings={[MORE, HIDDEN]} name={(key) => (byKey.has(key) ? `#${byKey.get(key)!.name}` : undefined)} onorder={reorder}>
		{#snippet item(key)}
			{@const row = byKey.get(key)}
			{#if row}
				{@const off = row.placing === 'hidden'}
				<span class="name" class:off>#{row.name}</span>
				<SeriesProgress progress={row.progress} />
				<span class="toggle"><Button variant="icon" size="sm" icon={off ? 'eye' : 'eye-off'} label="{off ? 'Show' : 'Hide'} #{row.name}" onclick={() => toggle(key, !off)} /></span>
			{:else}
				<span class="heading">{key === MORE ? 'Show more' : 'Hidden'}</span>
			{/if}
		{/snippet}
	</SortableList>
</div>

<style>
	.series-arranger {
		max-width: 32rem;
	}

	.name {
		min-width: 0;
		margin-inline-end: var(--space-2);
		overflow-wrap: anywhere;
	}

	.name.off {
		color: var(--text-muted);
	}

	.toggle {
		margin-inline-start: auto;
	}

	.heading {
		flex: 1;
		margin-block-start: var(--space-3);
		padding-block: var(--space-1);
		border-block-end: 1px solid var(--border-subtle);
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}
</style>
