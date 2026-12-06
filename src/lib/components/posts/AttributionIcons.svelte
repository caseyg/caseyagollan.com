<script lang="ts">
	import { attributionCodes, attributionName, attributionParts } from '$lib/authorship';
	import { ATTRIBUTION_ICONS } from '$lib/attribution-icons';

	/**
	 * An AI Attribution statement as the toolkit's row of icons, one for each component it
	 * states (aiattribution.github.io): how much is an AI's, what it contributed, who began
	 * it, whether it was reviewed.
	 */
	let { statement }: { statement: string } = $props();
	const codes = $derived(attributionCodes(attributionParts(statement) ?? { contributions: [], initiatives: [] }).filter((code) => ATTRIBUTION_ICONS[code]));
</script>

{#if codes.length}
	<span class="attribution-icons">
		{#each codes as code (code)}<span class="icon" role="img" aria-label={attributionName(code)} title={attributionName(code)}>{@html ATTRIBUTION_ICONS[code]}</span>{/each}
	</span>
{/if}

<style>
	.attribution-icons {
		display: inline-flex;
		gap: 0.2em;
		vertical-align: -0.2em;
	}

	.icon {
		display: inline-flex;
	}

	.icon :global(svg) {
		width: 1.15em;
		height: 1.15em;
	}
</style>
