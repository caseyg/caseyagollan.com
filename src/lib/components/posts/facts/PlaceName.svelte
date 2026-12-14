<script lang="ts">
	import type { Place } from '$lib/post-facts';

	/** A place's name, linked to its site when it has one; a place with only coordinates is called by them. */
	let { place }: { place: Place } = $props();
</script>

{#if place.url}<a class="p-name u-url" href={place.url}>{place.name ?? place.url}</a>{:else if place.name}<span class="p-name">{place.name}</span>{:else}Dropped pin{/if}
