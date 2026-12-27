<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import YearScrubber from './YearScrubber.svelte';

	const { Story } = defineMeta({ title: 'Posts/YearScrubber', component: YearScrubber, tags: ['!autodocs'] });
	const few = [2017, 2018, 2020, 2022, 2023, 2024, 2025, 2026];
	const many = Array.from({ length: 19 }, (_, at) => 2008 + at);
	const counts = Object.fromEntries(many.map((year, at) => [year, 12 + ((at * 137) % 520)]));
	let year = $state(2026);
	let long = $state(2014);
</script>

<!--
	The bar that floats at the foot of the window over the Year section of /posts/stats/: drag, press
	along the line, or step with the arrows. Only years with posts are stops.
-->
<Story asChild name="A few years">
	<div style="max-width:30rem"><YearScrubber years={few} {year} {counts} onpick={(next) => (year = next)} /></div>
</Story>
<Story asChild name="Many years">
	<div style="max-width:30rem"><YearScrubber years={many} year={long} {counts} onpick={(next) => (long = next)} /></div>
</Story>
<Story asChild name="No counts">
	<div style="max-width:30rem"><YearScrubber years={few} {year} onpick={(next) => (year = next)} /></div>
</Story>
<Story asChild name="One year">
	<div style="max-width:30rem"><YearScrubber years={[2026]} year={2026} counts={{ 2026: 69 }} onpick={() => {}} /></div>
</Story>
<Story asChild name="Phone width">
	<div style="width:20rem"><YearScrubber years={many} year={long} {counts} onpick={(next) => (long = next)} /></div>
</Story>
