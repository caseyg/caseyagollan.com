<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SparkBars from './SparkBars.svelte';

	const months = [3, 0, 5, 8, 2, 0, 0, 1, 4, 9, 14, 6, 3, 2, 0, 7, 11, 5, 4, 8, 12, 20, 16, 9];
	const years = [2, 0, 14, 60, 212, 340, 180, 44, 12, 0, 3, 8, 21, 37];
	const { Story } = defineMeta({ title: 'Primitives/SparkBars', component: SparkBars, tags: ['!autodocs'] });
</script>

<!-- Counts drawn small in the one ink, for a tile (LinkTile) or beside a heading. It fills the box it is put in. -->
<Story asChild name="Bars">
	<div style="width:9rem;height:3rem"><SparkBars values={months} label="Posts each month for two years" /></div>
</Story>
<!-- Squares that darken with the count; a span with none is an outline. -->
<Story asChild name="Cells">
	<div style="width:9rem;height:3rem"><SparkBars values={years} shape="cells" label="Photos each year" /></div>
</Story>
<!-- A span given as a list is stacked from the baseline, each place a strength of the ink: here articles, notes, replies. -->
<Story asChild name="Stacked">
	<div style="width:9rem;height:3rem"><SparkBars values={months.map((count, at) => [at % 5 ? 0 : 1, Math.ceil(count / 2), Math.floor(count / 3)])} label="Posts each month by kind" /></div>
</Story>
<Story asChild name="One busy month">
	<div style="width:9rem;height:3rem"><SparkBars values={[1, 0, 0, 1, 90, 2, 1, 0]} /></div>
</Story>
<Story asChild name="Empty">
	<div style="width:9rem;height:3rem"><SparkBars values={Array(24).fill(0)} /></div>
</Story>
<Story asChild name="Narrow">
	<div style="width:4rem;height:2rem"><SparkBars values={months} /></div>
</Story>
