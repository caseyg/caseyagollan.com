<script lang="ts">
	import { onMount } from 'svelte';
	import { DotNav, type DotNavItem } from '$lib/components/ui';
	import { sameRef, seriesHref, type OutlineLine } from '$lib/tag-outline';
	import { hasDrafts, seriesHill, seriesLineNote, type HillPlaces } from '$lib/series-hill';

	interface Props {
		/** The series' outline in reading order. */
		lines: OutlineLine[];
		/** The series' tag, naming the dots and reading its drafts' places from the hill chart. */
		tag: string;
		/** The page being read, ringed. */
		current?: string;
		/** The drafts' places, given instead of read, as in stories. */
		places?: HillPlaces;
		/** Beside something being written: dots open in a new tab. */
		writing?: boolean;
	}

	let { lines, tag, current, places: given, writing = false }: Props = $props();
	let read = $state<HillPlaces>();
	let edits = $state<Map<string, string>>();
	const places = $derived(given ?? read);
	let now = $state<Date>();
	onMount(() => {
		now = new Date();
	});
	$effect(() => {
		if (!given && hasDrafts(lines)) void seriesHill(tag).then((found) => ((read = found.places), (edits = found.edits)));
	});

	const items = $derived(
		lines
			.filter((line) => !line.related && !line.ref.startsWith('/tags/'))
			.map((line): DotNavItem => ({
				key: line.ref,
				label: line.title,
				detail: seriesLineNote(line, places, now),
				// A draft's dot opens it only for the signed-in owner, whose hill carries the editor's address.
				href: line.draft ? (line.href ?? edits?.get(sameRef(line.ref))) : seriesHref(line, tag),
				done: !line.draft && !!line.href,
				current: !!current && (sameRef(line.ref) === sameRef(current) || (!!line.href && sameRef(line.href) === sameRef(current)))
			}))
	);
</script>

<!-- A series as dots, one a piece in reading order: published filled, drafts hollow, the page being read ringed. -->
{#if items.length}<DotNav {items} label="#{tag}, piece by piece" newTab={writing} />{/if}
