<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { Chip, SegmentedPill, type ListPlace } from '$lib/components/ui';
	import { findLens } from '$lib/lenses';
	import { OWN_LABEL } from '$lib/posts-filter';
	import { ownPassages, passageDataPath, type PassageGroup, type PassageKind } from '$lib/passages';
	import PassageList from './PassageList.svelte';

	interface Props {
		kind: PassageKind;
		/** The newest posts' passages, drawn into the page. */
		first: readonly PassageGroup[];
		/** There are more than `first`, to load once the page runs. */
		more?: boolean;
	}

	let { kind, first, more = false }: Props = $props();

	let all = $state.raw<PassageGroup[]>();
	let scope = $state('all');
	// Quotes and scarequotes lead to one another.
	const other = $derived(kind === 'quotes' ? { lens: findLens('scarequotes')!, words: '““scarequotes””' } : kind === 'scarequotes' ? { lens: findLens('quotes')!, words: '“quotes”' } : undefined);
	let list = $state<PassageList>();
	export const capture = (): ListPlace | undefined => list?.capture();
	export const restore = (place: ListPlace | undefined) => list?.restore(place);

	const groups = $derived(scope === 'casey' ? ownPassages(all ?? first) : (all ?? first));

	onMount(() => {
		if (new URLSearchParams(location.search).get('by') === 'casey') scope = 'casey';
		if (more) fetch(passageDataPath(kind))
			.then((response) => (response.ok ? (response.json() as Promise<PassageGroup[]>) : undefined))
			.then((loaded) => { if (loaded) all = loaded; })
			.catch(() => {});
	});

	/** Kept in the address, as the feed's own switch is. */
	function keep(next: string) {
		const url = new URL(location.href);
		if (next === 'casey') url.searchParams.set('by', 'casey');
		else url.searchParams.delete('by');
		replaceState(url, page.state);
	}
</script>

<!-- A lens page's passages, with whose words to show: everything on the site, or only what Casey wrote. -->
<div class="passages">
	<div class="bar">
		{#if other}<Chip href={other.lens.href}>{other.words}</Chip>{/if}
		<div class="scope">
			<SegmentedPill label="Whose words" size="md" tone="quiet" bind:value={scope} onValueChange={keep} segments={[{ label: 'Everyone', value: 'all' }, { label: OWN_LABEL, value: 'casey' }]} />
		</div>
	</div>
	<!-- Each scope is a list of its own, which keeps its rows until it is gone. -->
	{#each [{ scope, groups }] as one (one.scope)}<PassageList bind:this={list} groups={one.groups} />{/each}
</div>

<style>
	.bar { display: flex; align-items: center; margin-bottom: var(--space-4); }
	.scope { margin-inline-start: auto; }
</style>
