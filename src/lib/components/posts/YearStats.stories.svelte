<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import YearStats from './YearStats.svelte';
	import { withoutPeople } from '$lib/post-stats';
	import { SAMPLE_NOW, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Posts/YearStats', component: YearStats, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });
	const data = sampleStats();
</script>

<!--
	The year layers of /posts/stats/: pick a year for its days, hours, lengths, the same stretch of the
	year before, its words and the word of each month, its busiest day and its pictures. Sites linked
	shows only with the owner's data, which names them.
-->
<Story asChild name="Visitor, this year">
	<div style="padding:var(--space-5)"><YearStats data={withoutPeople(data)} now={SAMPLE_NOW} /></div>
</Story>
<Story asChild name="Owner, with sites linked">
	<div style="padding:var(--space-5)"><YearStats {data} now={SAMPLE_NOW} /></div>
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
