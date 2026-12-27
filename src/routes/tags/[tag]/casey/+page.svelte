<script lang="ts">
	import TagPage from '../+page.svelte';
	import type { PageData, Snapshot } from './$types';
	let { data }: { data: PageData } = $props();
	let page = $state<TagPage>();
	export const snapshot: Snapshot = { capture: () => page?.snapshot.capture(), restore: (place) => page?.snapshot.restore(place) };
</script>

<TagPage bind:this={page} {data} />
