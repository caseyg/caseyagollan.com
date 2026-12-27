<script lang="ts">
	import { onMount } from 'svelte';
	import { page } from '$app/state';
	import { replaceState } from '$app/navigation';
	import { aiLabel } from '$lib/authorship';
	import ModelMark from '$lib/components/ModelMark.svelte';
	import { Icon, ToggleChip } from '$lib/components/ui';
	import { AI_CUTOFF, filterSlop, levelCounts, nameCounts, readChoice, SLOP_LEVELS, subjectName, UNNAMED, writeChoice, type SlopChoice, type SlopItem } from '$lib/slop';
	import { AI_DATES, datesBetween } from '$lib/ai-dates';
	import { filterIndex } from '$lib/post-index';
	import AiLevelIcon from './AiLevelIcon.svelte';
	import type { ListPlace } from '$lib/components/ui';
	import PostIndex from './PostIndex.svelte';

	interface Props {
		/** Posts that say how much of them is an AI's or that they are about AI, and pre-AI ones, newest first. */
		items: readonly SlopItem[];
		/** How many posts are pre-AI, while `items` has only the first of them. */
		preTotal?: number;
	}

	let { items, preTotal }: Props = $props();

	let choice = $state.raw<SlopChoice>({ levels: [], providers: [], models: [], about: [] });
	let list = $state<PostIndex>();
	export const capture = (): ListPlace | undefined => list?.capture();
	export const restore = (place: ListPlace | undefined) => list?.restore(place);

	const shown = $derived(filterSlop(items, choice));
	const byKey = $derived(new Map(items.map((item) => [item.key, item])));
	const ROWS = [{ row: 'providers', label: 'Providers', unnamed: 'Provider not named' }, { row: 'models', label: 'Made with', unnamed: 'Model not named' }, { row: 'about', label: 'About', unnamed: '' }] as const;
	const uid = $props.id();
	let query = $state('');
	const dates = $derived(datesBetween(filterIndex(shown, query, [], []), choice, !!query.trim() || Object.values(choice).some((row) => row.length)));
	const LONG = new Intl.DateTimeFormat('en-US', { dateStyle: 'long', timeZone: 'UTC' });
	const narrowed = $derived(!!(choice.providers.length || choice.models.length || choice.about.length));
	const chosen = (list: readonly string[], one: string) => list.some((other) => other.toLowerCase() === one.toLowerCase());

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
	Posts by how much of them is an AI's: a chip per level, from none to slop, and for those from before
	AI, then per provider, per model, tool or method it was made with, and per subject, over a concise list (`PostIndex`) with its subjects, the models' marks and the level's sign at the end of each line,
	parted at the days AIs came out (`AI_DATES`), ChatGPT's first among them.
-->
<div class="slop-index">
	<div class="chips" role="group" aria-label="Levels">
		{#each levelCounts(items, choice) as [level, count] (level)}
			<ToggleChip
				disabled={!count && !choice.levels.includes(level)}
				bind:pressed={() => choice.levels.includes(level), (on) => choose({ ...choice, levels: switched(choice.levels, level, on) })}
			><span class="mark" aria-hidden="true">{#if level === 'pre'}<Icon name="history" size={14} />{:else}<AiLevelIcon {level} />{/if}</span>{SLOP_LEVELS[level]}<span class="count">{level === 'pre' && !narrowed ? (preTotal ?? count) : count}</span></ToggleChip>
		{/each}
	</div>
	{#each ROWS as { row, label, unnamed } (row)}
		<div class="chips" role="group" aria-labelledby="{uid}-{row}">
			<span class="row" id="{uid}-{row}">{label}</span>
			{#each nameCounts(items, row, choice) as [name, count] (name)}
				<ToggleChip
					disabled={!count && !chosen(choice[row], name)}
					bind:pressed={() => chosen(choice[row], name), (on) => choose({ ...choice, [row]: switched(choice[row], name, on) })}
				>{#if name === UNNAMED}{unnamed}{:else}{#if row === 'providers'}<ModelMark by={name} />{/if}{row === 'providers' ? name : subjectName(name)}{/if}<span class="count">{count}</span></ToggleChip>
			{/each}
		</div>
	{/each}
	<PostIndex bind:this={list} items={shown} label="Posts" years divide={dates} bind:query>
		{#snippet divider(day)}
			{@const known = AI_DATES.find((one) => one.date === day)}
			<time datetime={day}>{LONG.format(new Date(day))}</time>:
			{#if known}<a href={known.href}>{known.text}</a>{:else}ChatGPT is released. Posts before it are pre-AI, as in Tega Brain’s <a href="https://tegabrain.com/Slop-Evader">Slop Evader</a>.{/if}
		{/snippet}
		{#snippet action(item)}
			{@const { level, models } = byKey.get(item.key)!}
			{#if level && level !== 'pre'}<span class="label">
				{#each models as model (model)}<span class="mark" role="img" aria-label={aiLabel(model)} title={aiLabel(model)}><ModelMark by={model} /></span>{/each}
				<AiLevelIcon {level} label="header" />
			</span>{/if}
		{/snippet}
	</PostIndex>
</div>

<style>
	.slop-index { display: flex; flex-direction: column; gap: var(--space-2); }
	.chips { display: flex; flex-wrap: wrap; gap: var(--space-1); }
	.chips :global(.toggle-chip) { align-items: center; gap: var(--space-1); }
	.mark { display: inline-flex; font-size: var(--fs-sm); }
	.row { align-self: center; margin-right: var(--space-1); color: var(--text-muted); font-size: var(--fs-xs); }
	.count { color: var(--text-muted); font-variant-numeric: tabular-nums; }
	.label { display: inline-flex; flex: none; align-items: center; gap: var(--space-1); font-size: var(--fs-xs); }
</style>
