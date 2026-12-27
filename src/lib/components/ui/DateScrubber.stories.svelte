<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import DateScrubber from './DateScrubber.svelte';

	const { Story } = defineMeta({ title: 'Primitives/DateScrubber', component: DateScrubber, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	// 2019 has a single month, whose year has no room for its label.
	const months = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].flatMap((year) =>
		(year === 2019 ? [6] : [12, 11, 9, 8, 6, 5, 3, 1]).map((month) => `${year}-${String(month).padStart(2, '0')}`)
	);
	let month = $state(months[20]);
</script>

<!-- Drag the handle, press along the line, or focus it and use the arrow keys. -->
<Story asChild name="Default">
	<div style="height:100vh"><DateScrubber {months} {month} onpick={(next) => (month = next)} /></div>
</Story>
<!-- As it is while dragged, with what was picked on its way. -->
<Story asChild name="Held">
	<div style="height:100vh"><DateScrubber {months} {month} held busy onpick={(next) => (month = next)} /></div>
</Story>
