<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ActivityTable from './ActivityTable.svelte';
	import { Button, TextField } from '$lib/components/ui';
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
<Story name="Names to press" args={{ label: 'Person', rows: grouped, external: true, onpick: (row: { label: string }) => console.log(row.label) }} />
<Story name="Limited" args={{ label: 'Person', rows: grouped, external: true, limit: 3 }} />
<!-- `tools` puts buttons at the end of each name, shown as the row is pointed at; `editor` takes the name's place for the row that is `editing`. -->
<Story asChild name="With tools">
	<ActivityTable label="Person" rows={grouped} external editing={grouped[1]?.id}>
		{#snippet tools(row)}<Button variant="icon" size="sm" icon="pencil" label="Rename {row.label}" />{/snippet}
		{#snippet editor(row)}<TextField label="Name" hideLabel value={row.label} />{/snippet}
	</ActivityTable>
</Story>
<Story name="Tags" args={{ label: 'Tag', rows: stats.tags }} />
<Story name="Empty" args={{ label: 'Tag', rows: [] }} />
<Story asChild name="Phone width">
	<div style="width:20rem"><ActivityTable label="Person" rows={stats.people} external /></div>
</Story>
