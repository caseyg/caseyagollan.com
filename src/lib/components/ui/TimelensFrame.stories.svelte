<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import TimelensFrame from './TimelensFrame.svelte';

	const { Story } = defineMeta({ title: 'Primitives/TimelensFrame', component: TimelensFrame, args: { id: 'dfa2dd6bf3c2c7ff', at: 0.5 }, argTypes: { at: { control: { type: 'range', min: 0, max: 1, step: 0.01 } } } });
</script>

<!-- Over a picture of any shape, which it covers. Move `at` through the film. -->
<Story name="Default">
	{#snippet template(args)}
		<div style="position: relative; width: 20rem; aspect-ratio: 4 / 3"><TimelensFrame {...args} /></div>
	{/snippet}
</Story>
