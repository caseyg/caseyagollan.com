<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { AI_LEVELS, aiLabel } from '$lib/authorship';
	import ModelMark from '$lib/components/ModelMark.svelte';
	import { ToggleChip } from '$lib/components/ui';
	import { filterSlop, levelCounts, modelCounts, readChoice, UNNAMED, writeChoice, type SlopChoice, type SlopItem } from '$lib/slop';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import PostIndex from './PostIndex.svelte';

	interface Props {
		/** Posts that say how much of them is an AI's, newest first. */
		items: readonly SlopItem[];
	}

	let { items }: Props = $props();

	let choice = $state.raw<SlopChoice>({ levels: [], models: [] });
	const shown = $derived(filterSlop(items, choice));
	const byKey = $derived(new Map(items.map((item) => [item.key, item])));
	const chosen = (model: string) => choice.models.some((one) => one.toLowerCase() === model.toLowerCase());

	onMount(() => { choice = readChoice(new URLSearchParams(location.search)); });

	/** Kept in the address, as the other lenses' switch is. */
	function choose(next: SlopChoice) {
		choice = next;
		const url = new URL(location.href);
		writeChoice(url.searchParams, next);
		replaceState(url, page.state);
	}
	const switched = <T extends string>(list: readonly T[], one: T, on: boolean) => {
		const rest = list.filter((other) => other.toLowerCase() !== one.toLowerCase());
		return on ? [...rest, one] : rest;
	};
</script>

<!--
	Posts by how much of them is an AI's: a chip per level, from none to slop, and per model named,
	over a concise list (`PostIndex`) with the models' marks and the level's sign at the end of each line.
-->
<div class="slop-index">
	<div class="chips" role="group" aria-label="Levels">
		{#each levelCounts(items, choice.models) as [level, count] (level)}
			<ToggleChip
				disabled={!count && !choice.levels.includes(level)}
				bind:pressed={() => choice.levels.includes(level), (on) => choose({ ...choice, levels: switched(choice.levels, level, on) })}
			><span class="mark" aria-hidden="true"><AiLevelIcon {level} /></span>{AI_LEVELS[level].name}<span class="count">{count}</span></ToggleChip>
		{/each}
	</div>
	<div class="chips" role="group" aria-label="Models">
		{#each modelCounts(items, choice.levels) as [model, count] (model)}
			<ToggleChip
				disabled={!count && !chosen(model)}
				bind:pressed={() => chosen(model), (on) => choose({ ...choice, models: switched(choice.models, model, on) })}
			>{#if model === UNNAMED}Model not named{:else}<ModelMark by={model} />{aiLabel(model)}{/if}<span class="count">{count}</span></ToggleChip>
		{/each}
	</div>
	<PostIndex items={shown} label="Posts" years>
		{#snippet action(item)}
			{@const { level, models } = byKey.get(item.key)!}
			<span class="label">
				{#each models as model (model)}<span class="mark" role="img" aria-label={aiLabel(model)} title={aiLabel(model)}><ModelMark by={model} /></span>{/each}
				<AiLevelIcon {level} label="header" />
			</span>
		{/snippet}
	</PostIndex>
</div>

<style>
	.slop-index { display: flex; flex-direction: column; gap: var(--space-2); }
	.chips { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.chips :global(.toggle-chip) { align-items: center; gap: var(--space-1); }
	.mark { display: inline-flex; font-size: var(--fs-sm); }
	.count { color: var(--text-muted); font-variant-numeric: tabular-nums; }
	.label { display: inline-flex; flex: none; align-items: center; gap: var(--space-1); font-size: var(--fs-xs); }
</style>
