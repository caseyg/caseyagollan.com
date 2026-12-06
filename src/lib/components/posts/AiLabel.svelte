<script lang="ts">
	import { aiLabel, aiLevel, attributionParts } from '$lib/authorship';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import ModelMark from '$lib/components/ModelMark.svelte';

	/**
	 * A post's AI label: how much of it is an AI's as a signal word panel, then whose model it
	 * was, each with its maker's mark, maker and name ("Anthropic · Claude Fable 5.2"). Read
	 * from the post's AI Attribution statement; nothing for one that states no proportion.
	 */
	let { statement, look = 'panel' }: { statement: string; /** How the level is drawn: sign and name in one panel, the sign beside the highlighted name, or the name as a classic sign header. */ look?: 'panel' | 'apart' | 'header' } = $props();
	const level = $derived(aiLevel(statement));
	const models = $derived((attributionParts(statement)?.model ?? '').split(/,\s*/).filter(Boolean));
</script>

{#if level}
	<span class="ai-label">
		<AiLevelIcon {level} label={look === 'panel' ? true : look} />
		{#each models as model (model)}<span class="who"><ModelMark by={model} />{aiLabel(model)}</span>{/each}
	</span>
{/if}

<style>
	.ai-label {
		display: inline-flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-3);
	}

	.who {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
	}
</style>
