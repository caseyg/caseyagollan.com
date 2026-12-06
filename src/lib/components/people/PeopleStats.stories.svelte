<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { SAMPLE_NOW, samplePeople, sampleStats } from '$lib/storybook/post-stats';
	import PeopleStats from './PeopleStats.svelte';

	const { Story } = defineMeta({ title: 'People/PeopleStats', component: PeopleStats, tags: ['!autodocs'], parameters: { layout: 'padded' } });
	const data = sampleStats();
</script>

<!-- Whose posts the posts answer, as numbers. Grouped accounts count as one person. -->
<Story name="Visitor" args={{ data, people: samplePeople(), now: SAMPLE_NOW }} />
<Story name="Owner" args={{ data, people: samplePeople(), now: SAMPLE_NOW, editHref: '/posts/stats/people/edit' }} />
<Story name="Nobody grouped" args={{ data, now: SAMPLE_NOW }} />
<Story name="No posts" args={{ data: { entries: [], tagNames: {}, people: {} }, now: SAMPLE_NOW }} />
<Story asChild name="Phone width">
	<div style="width:22rem"><PeopleStats {data} people={samplePeople()} now={SAMPLE_NOW} /></div>
</Story>
