<script lang="ts">
	import type { Place } from '$lib/post-facts';

	/**
	 * A place's address, coordinates and note as lines under a fact card's title. Its name is the title's,
	 * so this draws what follows it; the caller puts both inside the element carrying the h-card.
	 */
	let { place }: { place: Place } = $props();
</script>

{#if place.address.length}
	<p class="fact-line">
		{#each place.address as part, i (part.key)}{i > 0 ? ', ' : ''}<span class="p-{part.key}">{part.value}</span>{/each}
	</p>
{/if}
{#if place.map}
	<p class="fact-line">
		<a href={place.map} class="h-geo" rel="noopener"><data class="p-latitude" value={place.latitude}></data><data class="p-longitude" value={place.longitude}></data>{Number(place.latitude).toFixed(4)}, {Number(place.longitude).toFixed(4)}</a>
	</p>
{/if}
{#if place.note}<p class="p-note">{place.note}</p>{/if}
