<script lang="ts">
	import { aiModel } from '$lib/authorship';
	import claude from '../../../static/logos/ai/claude.svg?raw';
	import chatgpt from '../../../static/logos/ai/chatgpt.svg?raw';
	import gemini from '../../../static/logos/ai/gemini.svg?raw';
	import glm from '../../../static/logos/ai/glm.svg?raw';
	import deepseek from '../../../static/logos/ai/deepseek.svg?raw';
	import other from '../../../static/logos/ai/ai.svg?raw';

	/**
	 * The mark of the maker of a named model, in the maker's colour (`--brand-ai-<id>`): the
	 * same marks an AI's words open with (static/logos/ai), a sparkle for a model the list
	 * doesn't know.
	 */
	let { by, plain = false }: { /** A model or maker as a mark names it: "Claude Fable 5.2", "OpenAI". */ by: string; /** In the text's colour, for a coloured ground the maker's colour wouldn't read on. */ plain?: boolean } = $props();
	const MARKS: Record<string, string> = { claude, chatgpt, gemini, glm, deepseek };
	const known = $derived(aiModel(by));
</script>

<span class="model-mark" style:color={known && !plain ? `var(--brand-ai-${known.id})` : undefined} aria-hidden="true">{@html known ? MARKS[known.id] : other}</span>

<style>
	.model-mark {
		display: inline-flex;
		flex: none;
	}

	.model-mark :global(svg) {
		width: 1em;
		height: 1em;
		fill: currentColor;
	}
</style>
