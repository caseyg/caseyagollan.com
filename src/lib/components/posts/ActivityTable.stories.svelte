<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ActivityTable from './ActivityTable.svelte';
	import { postStats } from '$lib/post-stats';
	import { peopleStats } from '$lib/people-stats';
	import { SAMPLE_NOW, samplePeople, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Posts/ActivityTable', component: ActivityTable, tags: ['!autodocs'] });
	const stats = postStats(sampleStats(), SAMPLE_NOW);
	const grouped = peopleStats(sampleStats(), samplePeople(), SAMPLE_NOW).people;
</script>

<!-- What the posts are of, about and answering: a count, how long since the last one, and the months they fell in. -->
<Story name="Types" args={{ label: 'Type', rows: stats.types }} />
<Story name="People" args={{ label: 'Person', rows: stats.people, external: true }} />
<!-- A person of several accounts is one row; pressing it shows each account under it. -->
<Story name="People grouped" args={{ label: 'Person', rows: grouped, external: true }} />
<Story name="Limited" args={{ label: 'Person', rows: grouped, external: true, limit: 3 }} />
<Story name="Tags" args={{ label: 'Tag', rows: stats.tags }} />
<Story name="Empty" args={{ label: 'Tag', rows: [] }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><ActivityTable label="Person" rows={stats.people} external /></div>
</Story>
