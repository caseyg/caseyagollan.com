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
	Series are stacked and told apart by looks of the one ink (strengths, hatching, stripes, an outline);
	series set aside, such as other people's posts, take the dark ink. A legend names them.
-->
<Story name="By type" args={{ title: 'Posts a month', series: stats.series, buckets: stats.months }} />
<Story name="Words by type" args={{ title: 'Words a month', series: stats.wordSeries, buckets: stats.wordMonths }} />
<Story name="Every look" args={{ title: 'Every look', series: [...['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven'], ...['Apart one', 'Apart two', 'Apart three'].map((name) => ({ name, aside: true }))], buckets: Array.from({ length: 12 }, (_, i) => ({ label: `Month ${i + 1}`, values: Array.from({ length: 10 }, (_, s) => 2 + ((i + s) % 4)) })) }} />
<Story name="Two series" args={{ title: 'Posts a month', series: ['Mine', 'Others'], buckets: stats.months.map((bucket) => ({ ...bucket, values: [bucket.values.slice(0, -2).reduce((a, b) => a + b, 0), bucket.values.slice(-2).reduce((a, b) => a + b, 0)], tips: undefined })) }} />
<Story name="One series" args={{ title: 'Words a month', buckets: stats.wordMonths.map((bucket) => ({ ...bucket, values: [bucket.values.reduce((a, b) => a + b, 0)], tips: undefined })) }} />
<Story name="A few bars" args={{ title: 'Posts a year', buckets: [{ label: '2023', tick: '2023', values: [8] }, { label: '2024', tick: '2024', values: [31] }, { label: '2025', tick: '2025', values: [12] }, { label: '2026', tick: '2026', values: [19] }] }} />
<Story name="Empty" args={{ title: 'Posts a month', buckets: [] }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><BarChart title="Posts a month" series={stats.series} buckets={stats.months} /></div>
</Story>
