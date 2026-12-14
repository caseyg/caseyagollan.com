<script lang="ts">
	import Icon from './Icon.svelte';

	/**
	 * A rating drawn as stars, filled up to the rating (whole stars; a half is rounded to the nearer). The number
	 * itself is in the page for readers and microformats (`p-rating`, `p-best`, `p-worst`), hidden from sight.
	 */
	interface Props {
		rating: number;
		best?: number;
		worst?: number;
		/** Off, the rating is only drawn (for a place that already carries the properties). */
		properties?: boolean;
	}

	let { rating, best = 5, worst = 1, properties = true }: Props = $props();
	const filled = $derived(Math.round(Math.min(best, Math.max(0, rating))));
</script>

<span class="stars" role="img" aria-label="{rating} out of {best}">
	{#each Array.from({ length: best }, (_, i) => i) as i (i)}
		<span class="star" class:on={i < filled}><Icon name="star" size={16} /></span>
	{/each}
	{#if properties}
		<data class="p-rating" value={rating}></data><data class="p-best" value={best}></data><data class="p-worst" value={worst}></data>
	{/if}
</span>

<style>
	.stars {
		display: inline-flex;
		gap: 0.1rem;
		vertical-align: -0.2em;
		color: var(--border-strong);
	}

	.star {
		display: inline-flex;
	}

	.star.on {
		color: var(--text-primary);
	}

	.star.on :global(svg) {
		fill: currentColor;
	}
</style>
