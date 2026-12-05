<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ActivityTable from './ActivityTable.svelte';
	import { postStats } from '$lib/post-stats';
	import { SAMPLE_NOW, sampleStats } from '$lib/storybook/post-stats';

	const { Story } = defineMeta({ title: 'Posts/ActivityTable', component: ActivityTable, tags: ['!autodocs'] });
	const stats = postStats(sampleStats(), SAMPLE_NOW);
</script>

<!-- What the posts are of, about and answering: a count, how long since the last one, and the months they fell in. -->
<Story name="Types" args={{ label: 'Type', rows: stats.types }} />
<Story name="People" args={{ label: 'Person', rows: stats.people, external: true }} />
<Story name="Tags" args={{ label: 'Tag', rows: stats.tags }} />
<Story name="Empty" args={{ label: 'Tag', rows: [] }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><ActivityTable label="Person" rows={stats.people} external /></div>
</Story>
