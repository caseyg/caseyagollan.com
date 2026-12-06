<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { PeopleMap } from '$lib/people';
	import { identities } from '$lib/people-stats';
	import { samplePeople, sampleStats } from '$lib/storybook/post-stats';
	import PeopleEditor from './PeopleEditor.svelte';

	const { Story } = defineMeta({ title: 'People/PeopleEditor', component: PeopleEditor, tags: ['!autodocs'] });
	const accounts = identities(sampleStats());
	let fresh = $state<PeopleMap>({ people: [] });
	let grouped = $state<PeopleMap>(samplePeople());
	let narrow = $state<PeopleMap>(samplePeople());
</script>

<!-- Nothing grouped yet: the likely merges lead, then every account and site. -->
<Story name="Suggestions" asChild><PeopleEditor identities={accounts} bind:value={fresh} /></Story>
<!-- One person grouped; a suggestion offers to add to them only when it touches them. -->
<Story name="With people" asChild><PeopleEditor identities={accounts} bind:value={grouped} /></Story>
<Story name="No accounts" asChild><PeopleEditor identities={[]} value={{ people: [] }} /></Story>
<Story name="Phone width" asChild>
	<div style="width:22rem"><PeopleEditor identities={accounts} bind:value={narrow} /></div>
</Story>
