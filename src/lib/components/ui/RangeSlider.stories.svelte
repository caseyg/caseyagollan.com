<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import RangeSlider from './RangeSlider.svelte';

	const { Story } = defineMeta({ title: 'Primitives/RangeSlider', tags: ['autodocs'] });
</script>

<!-- A window over the steps picked: drag a handle to move that end, the window to move it whole. -->
<Story name="A stretch" asChild>
	<div style="width: 20rem"><RangeSlider labels={['First year', 'Last year']} min={2008} max={2026} value={[2012, 2018]} /></div>
</Story>

<!-- One step: a window one step wide. -->
<Story name="One value" asChild>
	<div style="width: 20rem"><RangeSlider labels={['First year', 'Last year']} min={2008} max={2026} value={[2018, 2018]} /></div>
</Story>

<Story name="Everything" asChild>
	<div style="width: 20rem"><RangeSlider labels={['First year', 'Last year']} min={2008} max={2026} value={[2008, 2026]} /></div>
</Story>

<Story name="Disabled" asChild>
	<div style="width: 20rem"><RangeSlider labels={['First year', 'Last year']} value={[20, 60]} disabled /></div>
</Story>
