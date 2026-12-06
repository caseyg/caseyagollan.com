<script lang="ts">
	import { SuggestField } from '$lib/components/ui';
	import listed from '$lib/data/ai-models.json';

	/**
	 * A field that names an AI model: free text, with the models Anthropic, OpenAI, Google and
	 * the Inference Cooperative list offered as it is typed, under their makers. The list is a
	 * copy of models.dev kept in src/lib/data/ai-models.json (`bun run models` refreshes it).
	 */
	interface Props {
		value?: string;
		label?: string;
		name?: string;
		placeholder?: string;
		bare?: boolean;
		hideLabel?: boolean;
	}

	let { value = $bindable(''), label = 'Model', name, placeholder, bare = false, hideLabel = false }: Props = $props();
	const groups = listed.providers.map((provider) => ({ name: provider.name, items: provider.models }));
</script>

<SuggestField {label} bind:value {groups} {name} {placeholder} {bare} {hideLabel} />
