<script lang="ts">
	import { AI_LEVELS, type AiLevel } from '$lib/authorship';

	/**
	 * How much of a post is an AI's, as a sign: "AI" struck out in green for none, a warning
	 * triangle in yellow for some and orange for mostly, a red no-entry for all of it. Colours
	 * are the `--level-ai-*` tokens.
	 */
	let { level, label = false }: { level: AiLevel; /** The step's name beside the sign. */ label?: boolean } = $props();
	const name = $derived(AI_LEVELS[level].name);
</script>

<span class="ai-level ai-level--{level}" role="img" aria-label={name} title={label ? undefined : name}>
	<svg viewBox="0 0 24 24" aria-hidden="true">
		{#if level === 'none'}
			<!-- The stroke clears a gap through the letters, so the two read apart at text size. -->
			<mask id="ai-level-strike"><rect width="24" height="24" fill="white" /><path d="M3 21 21 3" stroke="black" stroke-width="3.6" /></mask>
			<circle cx="12" cy="12" r="10.5" fill="none" stroke="currentColor" stroke-width="1.8" />
			<path d="M6 16.2 9.2 7.8l3.2 8.4M7.2 13.5h4M16.4 7.8v8.4" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" mask="url(#ai-level-strike)" />
			<path d="M4.6 19.4 19.4 4.6" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" />
		{:else if level === 'slop'}
			<circle cx="12" cy="12" r="11" fill="currentColor" />
			<rect x="5.5" y="10" width="13" height="4" rx="1" class="cut" />
		{:else}
			<path d="M10.3 2.9a2 2 0 0 1 3.4 0l9 15.1a2 2 0 0 1-1.7 3H3a2 2 0 0 1-1.7-3Z" fill="currentColor" />
			<path d="M12 8.5v5.2" fill="none" class="cut-line" stroke-width="2.2" stroke-linecap="round" />
			<circle cx="12" cy="17.3" r="1.3" class="cut" />
		{/if}
	</svg>
	{#if label}<span>{name}</span>{/if}
</span>

<style>
	.ai-level {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
	}

	svg {
		flex: none;
		width: 1.15em;
		height: 1.15em;
	}

	.ai-level--none svg { color: var(--level-ai-none); }
	.ai-level--some svg { color: var(--level-ai-some); }
	.ai-level--mostly svg { color: var(--level-ai-mostly); }
	.ai-level--slop svg { color: var(--level-ai-slop); }

	.cut { fill: var(--level-ai-cut); }
	.cut-line { stroke: var(--level-ai-cut); }
	.ai-level--slop .cut { fill: white; }
</style>
