<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { PeopleMap } from '$lib/people';
	import { SAMPLE_NOW, sampleMore, samplePeople, sampleStats } from '$lib/storybook/post-stats';
	import PeopleStats from './PeopleStats.svelte';

	const { Story } = defineMeta({ title: 'People/PeopleStats', component: PeopleStats, tags: ['!autodocs'], parameters: { layout: 'padded' } });
	const data = sampleStats();
	let changed = $state<PeopleMap>(samplePeople());
</script>

<!-- Whose posts the posts answer, as numbers. Grouped accounts count as one person. -->
<Story name="Visitor" args={{ data, people: samplePeople(), now: SAMPLE_NOW }} />
<Story name="Owner" args={{ data, people: samplePeople(), now: SAMPLE_NOW, editHref: '/posts/stats/people/edit' }} />
<!-- With `onchange`, each row of People shows a pencil and a plus as it is pointed at: the name is typed over in place, and an account is added from a field that offers what is known. -->
<Story asChild name="Owner, changing in place">
	<PeopleStats {data} people={changed} now={SAMPLE_NOW} editHref="/posts/stats/people/edit" known={sampleMore()} onchange={(next) => (changed = next)} />
</Story>
<Story name="Nobody grouped" args={{ data, now: SAMPLE_NOW }} />
<Story name="No posts" args={{ data: { entries: [], tagNames: {}, people: {} }, now: SAMPLE_NOW }} />
<Story asChild name="Phone width">
	<div style="width:22rem"><PeopleStats {data} people={samplePeople()} now={SAMPLE_NOW} /></div>
</Story>
