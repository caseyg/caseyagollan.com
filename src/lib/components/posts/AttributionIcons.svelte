<script lang="ts">
	import { aiLevel, attributionCodes, attributionName, attributionParts } from '$lib/authorship';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import { ATTRIBUTION_ICONS } from '$lib/attribution-icons';

	/**
	 * An AI Attribution statement as the toolkit's row of icons, one for each component it
	 * states (aiattribution.github.io): how much is an AI's, what it contributed, who began
	 * it, whether it was reviewed. How much is drawn as the site's own
	 * four-step sign (`AiLevelIcon`) in place of the toolkit's.
	 */
	let { statement, level: sign = true }: { statement: string; /** Whether the row opens with the level sign; off where an `AiLabel` already shows it. */ level?: boolean } = $props();
	const codes = $derived(attributionCodes(attributionParts(statement) ?? { contributions: [], initiatives: [] }).filter((code) => ATTRIBUTION_ICONS[code] && (sign || !aiLevel(code))));
</script>

{#if codes.length}
	<span class="attribution-icons">
		{#each codes as code (code)}{@const level = aiLevel(code)}{#if level}<AiLevelIcon {level} />{:else}<span class="icon" role="img" aria-label={attributionName(code)} title={attributionName(code)}>{@html ATTRIBUTION_ICONS[code]}</span>{/if}{/each}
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
