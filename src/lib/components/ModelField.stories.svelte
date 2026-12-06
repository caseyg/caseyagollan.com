<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ModelField from './ModelField.svelte';
	import { Row, RowList } from '$lib/components/ui';

	const { Story } = defineMeta({ title: 'Components/ModelField', component: ModelField, tags: ['!autodocs'] });
</script>

<!-- Names an AI model: type anything, or pick from the models Anthropic, OpenAI, Google and the Inference Cooperative list (a copy of models.dev), grouped by maker and narrowed as you type. -->
<Story asChild name="Empty">
	<div style="max-width: 20rem"><ModelField /></div>
</Story>

<Story asChild name="With a model">
	<div style="max-width: 20rem"><ModelField value="Claude Fable 5.2" /></div>
</Story>

<!-- As a row's value, the way the post options hold it. -->
<Story asChild name="In a row">
	<div style="max-width: 40rem"><RowList label="Options" flush><Row title="Model" fill>{#snippet action()}<ModelField bare placeholder="None" />{/snippet}</Row></RowList></div>
</Story>
