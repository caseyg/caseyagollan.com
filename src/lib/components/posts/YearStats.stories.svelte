<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import YearStats from './YearStats.svelte';
	import { withoutPeople } from '$lib/post-stats';
	import { SAMPLE_NOW, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Posts/YearStats', component: YearStats, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });
	const data = sampleStats();
</script>

<!--
	The year layers of /posts/stats/. Every year is drawn at once, a square per week, and a year is
	picked by its label or any of its squares. The year in hand then shows its days with each month's
	word, its hours and longest sitting, its own words and the ones new that year, habits of the
	writing, its questions, whose words they are (only where an AI wrote some), where the posts were
	first posted, lengths, the same stretch of the year before, what its pictures show, and its busiest
	day. Sites linked shows only with the owner's data, which names them.
-->
<Story asChild name="Visitor, this year">
	<div style="padding:var(--space-5)"><YearStats data={withoutPeople(data)} now={SAMPLE_NOW} /></div>
</Story>
<Story asChild name="Owner, with sites linked">
	<div style="padding:var(--space-5)"><YearStats {data} now={SAMPLE_NOW} /></div>
</Story>
<!-- With `address`, picking a year writes it to the page's address (`?year=2024`) and a year named there is picked on load. -->
<Story asChild name="Year kept in the address">
	<div style="padding:var(--space-5)"><YearStats data={withoutPeople(data)} now={SAMPLE_NOW} address /></div>
</Story>
<Story asChild name="A whole year">
	<div style="padding:var(--space-5)"><YearStats data={withoutPeople(data)} now={SAMPLE_NOW} year={2025} /></div>
</Story>
<Story asChild name="First year, nothing before">
	<div style="padding:var(--space-5)"><YearStats data={withoutPeople(data)} now={SAMPLE_NOW} year={2022} /></div>
</Story>
<Story asChild name="No words from the build">
	<div style="padding:var(--space-5)"><YearStats data={{ ...withoutPeople(data), words: undefined }} now={SAMPLE_NOW} /></div>
</Story>
<Story asChild name="No posts">
	<div style="padding:var(--space-5)"><YearStats data={{ entries: [], tagNames: {}, people: {} }} now={SAMPLE_NOW} /></div>
</Story>
<Story asChild name="Phone width">
	<div style="width:22.5rem;padding:var(--space-4)"><YearStats data={withoutPeople(data)} now={SAMPLE_NOW} /></div>
</Story>
