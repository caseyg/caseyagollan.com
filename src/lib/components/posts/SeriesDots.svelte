<script lang="ts">
	import { onMount } from 'svelte';
	import { DotNav, type DotNavItem } from '$lib/components/ui';
	import { sameRef, type OutlineLine } from '$lib/tag-outline';
	import { hasDrafts, seriesHillPlaces, seriesLineNote, type HillPlaces } from '$lib/series-hill';

	interface Props {
		/** The series' outline in reading order. */
		lines: OutlineLine[];
		/** The series' tag, naming the dots and reading its drafts' places from the hill chart. */
		tag: string;
		/** The page being read, ringed. */
		current?: string;
		/** The drafts' places, given instead of read, as in stories. */
		places?: HillPlaces;
	}

	let { lines, tag, current, places: given }: Props = $props();
	let read = $state<HillPlaces>();
	const places = $derived(given ?? read);
	let now = $state<Date>();
	onMount(() => {
		now = new Date();
	});
	$effect(() => {
		if (!given && hasDrafts(lines)) void seriesHillPlaces(tag).then((found) => (read = found));
	});

	const items = $derived(
		lines
			.filter((line) => !line.related && !line.ref.startsWith('/tags/'))
			.map((line): DotNavItem => ({
				key: line.ref,
				label: line.title,
				detail: seriesLineNote(line, places, now),
				// A draft's dot opens it only where its line carries the editor's address: for Casey.
				href: line.href,
				done: !line.draft && !!line.href,
				current: !!current && !!line.href && sameRef(line.href) === sameRef(current)
			}))
	);
</script>

<!-- A series as dots, one a piece in reading order: published filled, drafts hollow, the page being read ringed. -->
{#if items.length}<DotNav {items} label="#{tag}, piece by piece" />{/if}
