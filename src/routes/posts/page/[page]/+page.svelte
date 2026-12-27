<script lang="ts">
	import PostsPage from '../../+page.svelte';
	import type { PageData, Snapshot } from './$types';
	let { data }: { data: PageData } = $props();
	let page = $state<PostsPage>();
	export const snapshot: Snapshot = { capture: () => page?.snapshot.capture(), restore: (place) => page?.snapshot.restore(place) };
</script>

<PostsPage bind:this={page} {data} />
