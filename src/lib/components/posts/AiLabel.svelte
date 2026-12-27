<script lang="ts">
	import { aiLabel, aiLevel, attributionParts, type AiLevel } from '$lib/authorship';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import ModelMark from '$lib/components/ModelMark.svelte';
	import { AI_SIGNS } from '$lib/ai-signs';
	import { SignLabel } from '$lib/components/ui';
	import { levelHref } from '$lib/slop';

	/**
	 * A post's AI label: how much of it is an AI's as a signal word panel, then whose model it
	 * was, each with its maker's mark, maker and name ("Anthropic · Claude Fable 5.2"). Read
	 * from the post's AI Attribution statement; nothing for one that states no proportion.
	 */
	let { statement, look = 'panel', link = false }: { statement: string; /** Leads to the AI slop and friends page, at the posts of this level. */ link?: boolean; /** How the level is drawn: sign and name in one panel, the sign beside the highlighted name, the name as a classic sign header, or a whole sign with the models in its body beside or below the header. */ look?: 'panel' | 'apart' | 'header' | 'beside' | 'below' } = $props();
	const level = $derived(aiLevel(statement));
	const models = $derived((attributionParts(statement)?.model ?? '').split(/,\s*/).filter(Boolean));
</script>

{#snippet who(plain = false)}
	{#each models as model (model)}<span class="who"><ModelMark by={model} {plain} />{aiLabel(model)}</span>{/each}
{/snippet}

{#if level && link}
	<a href={levelHref(level)}>{@render label(level)}</a>
{:else if level}
	{@render label(level)}
{/if}

{#snippet label(level: AiLevel)}
{#if look === 'beside' || look === 'below'}
	{#if models.length}
		<SignLabel sign={AI_SIGNS[level]} layout={look}>{@render who(true)}</SignLabel>
	{:else}
		<SignLabel sign={AI_SIGNS[level]} />
	{/if}
{:else}
	<span class="ai-label">
		<AiLevelIcon {level} label={look === 'apart' || look === 'header' ? look : true} />
		{@render who()}
	</span>
{/if}
{/snippet}

<style>
	a {
		display: inline-flex;
		color: inherit;
		text-decoration: none;
	}

	a:hover {
		filter: brightness(1.1);
	}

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
