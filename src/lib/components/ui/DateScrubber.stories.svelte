<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import DateScrubber from './DateScrubber.svelte';

	const { Story } = defineMeta({ title: 'Primitives/DateScrubber', component: DateScrubber, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	// 2019 has a single month, so its label can run out of room.
	const months = [2026, 2025, 2024, 2023, 2022, 2021, 2020, 2019, 2018].flatMap((year) =>
		(year === 2019 ? [6] : [12, 11, 9, 8, 6, 5, 3, 1]).map((month) => `${year}-${String(month).padStart(2, '0')}`)
	);
	let place = $state(20.4);
</script>

<!-- Drag the handle, press along the line, or focus it and use the keys. -->
<Story asChild name="Default">
	<div style="height:100vh"><DateScrubber {months} {place} onscrub={(to) => (place = to)} /></div>
</Story>
<!-- As it is while dragged. -->
<Story asChild name="Held">
	<div style="height:100vh"><DateScrubber {months} {place} held onscrub={(to) => (place = to)} /></div>
</Story>
