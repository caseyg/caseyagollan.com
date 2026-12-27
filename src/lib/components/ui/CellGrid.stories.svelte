<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import CellGrid from './CellGrid.svelte';
	import { yearsOverview, yearStats } from '$lib/year-stats';
	import { SAMPLE_NOW, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Primitives/CellGrid', component: CellGrid, tags: ['!autodocs'] });
	const stats = yearStats(sampleStats(), 2026, SAMPLE_NOW);
	const past = yearStats(sampleStats(), 2025, SAMPLE_NOW);
	const years = yearsOverview(sampleStats(), SAMPLE_NOW);
	let picked = $state(years.rows.length - 1);
</script>

<!--
	Squares in rows, shaded in four strengths of the one ink. Point at a square, or focus the grid and
	use the arrow keys, for what it is and what it counts; press it, or Enter, to follow its link.
-->
<Story name="A year of days" args={{ label: 'Posts each day', rows: stats.days.rows, unit: 'posts' }} />
<Story name="A whole year" args={{ label: 'Posts each day', rows: past.days.rows, unit: 'posts' }} />
<Story name="Hours of the week" args={{ label: 'Posts by hour', rows: stats.hours.rows, ticks: stats.hours.ticks, unit: 'posts' }} />
<Story name="Pictures, hollow where undescribed" args={{ label: 'Pictures', rows: stats.pictures?.rows ?? [] }} />
<Story name="With a title" args={{ title: 'Posts each day', label: 'Posts each day', rows: stats.days.rows, unit: 'posts' }} />
<!-- Rows to pick from: a row's label is a button, a square picks its row, and the rows not picked step back. -->
<Story asChild name="Rows to pick, a year each">
	<CellGrid label="Posts each week of every year" rows={years.rows} unit="posts" {picked} onpick={(row) => (picked = row)} />
</Story>
<!-- A word at the end of each row: here the month's word, where it has one. -->
<Story name="Rows with a note" args={{ label: 'Posts each day', rows: stats.days.rows.map((row, at) => ({ ...row, note: at % 3 ? ['garden', 'zine', 'protocol', 'tomatoes'][at % 4] : undefined })), unit: 'posts' }} />
<Story name="Notes that go somewhere" args={{ label: 'Posts each day', rows: stats.days.rows.map((row, at) => ({ ...row, note: at % 3 ? ['garden', 'zine', 'protocol', 'tomatoes'][at % 4] : undefined })), unit: 'posts', wordHref: (word: string) => `#${word}` }} />
<Story name="Empty" args={{ label: 'Nothing', rows: [] }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><CellGrid label="Posts each day" rows={stats.days.rows} unit="posts" /></div>
</Story>
