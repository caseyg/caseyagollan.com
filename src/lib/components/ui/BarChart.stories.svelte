<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import BarChart from './BarChart.svelte';
	import { postStats } from '$lib/post-stats';
	import { SAMPLE_NOW, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Primitives/BarChart', component: BarChart, tags: ['!autodocs'] });
	const stats = postStats(sampleStats(), SAMPLE_NOW);
</script>

<!--
	Counts over time. Point at a bar, or focus the chart and use the arrow keys, for that span's figures
	and the posts behind them; press it, or Enter, for its month in the archive.
	Two series are stacked and told apart by strength of the one ink; a legend names them.
-->
<Story name="Two series" args={{ title: 'Posts a month', series: ['My posts', 'Likes and reposts'], buckets: stats.months }} />
<Story name="One series" args={{ title: 'Words a month', buckets: stats.wordMonths }} />
<Story name="A few bars" args={{ title: 'Posts a year', buckets: [{ label: '2023', tick: '2023', values: [8] }, { label: '2024', tick: '2024', values: [31] }, { label: '2025', tick: '2025', values: [12] }, { label: '2026', tick: '2026', values: [19] }] }} />
<Story name="Empty" args={{ title: 'Posts a month', buckets: [] }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><BarChart title="Posts a month" series={['My posts', 'Likes and reposts']} buckets={stats.months} /></div>
</Story>
