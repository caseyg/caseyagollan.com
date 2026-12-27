<script lang="ts">
	import { SuggestField } from '$lib/components/ui';
	import listed from '$lib/data/ai-models.json';
	import claude from '../../../static/logos/ai/claude.svg?raw';
	import chatgpt from '../../../static/logos/ai/chatgpt.svg?raw';
	import gemini from '../../../static/logos/ai/gemini.svg?raw';
	import other from '../../../static/logos/ai/ai.svg?raw';

	/**
	 * A field that names an AI model: free text, with the models Anthropic, OpenAI, Google and
	 * the Inference Cooperative list offered as it is typed, under their makers, each with
	 * its maker's mark and name beside it. The list is a
	 * copy of models.dev kept in src/lib/data/ai-models.json (`bun run models` refreshes it).
	 */
	interface Props {
		value?: string;
		label?: string;
		name?: string;
		placeholder?: string;
		bare?: boolean;
		hideLabel?: boolean;
		/** Offers this provider's models alone. */
		provider?: string;
	}

	let { value = $bindable(''), label = 'Model', name, placeholder, bare = false, hideLabel = false, provider }: Props = $props();
	// Each maker's mark in its colour (static/logos/ai, as the words' own marks); a sparkle for one with none.
	const MARKS: Record<string, [icon: string, color?: string]> = {
		Anthropic: [claude, 'var(--brand-ai-claude)'],
		OpenAI: [chatgpt, 'var(--brand-ai-chatgpt)'],
		Google: [gemini, 'var(--brand-ai-gemini)']
	};
	const groups = listed.providers.map((provider) => {
		const [icon, color] = MARKS[provider.name] ?? [other];
		return { name: provider.name, items: provider.models, icon, color };
	});
</script>

<SuggestField {label} bind:value groups={provider ? groups.filter((group) => group.name === provider) : groups} {name} {placeholder} {bare} {hideLabel} />
