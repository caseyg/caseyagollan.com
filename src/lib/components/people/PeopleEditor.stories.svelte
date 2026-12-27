<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { PeopleMap } from '$lib/people';
	import { identities } from '$lib/people-stats';
	import { sampleMore, samplePeople, sampleStats } from '$lib/storybook/post-stats';
	import PeopleEditor from './PeopleEditor.svelte';

	const { Story } = defineMeta({ title: 'People/PeopleEditor', component: PeopleEditor, tags: ['!autodocs'] });
	const accounts = identities(sampleStats());
	let fresh = $state<PeopleMap>({ people: [] });
	let grouped = $state<PeopleMap>(samplePeople());
	let partly = $state<PeopleMap>({ people: [{ id: 'ada-okafor', name: 'Ada Okafor', members: ['@ada@example.social', 'okafor.example'] }] });
	let offering = $state<PeopleMap>(samplePeople());
	let narrow = $state<PeopleMap>(samplePeople());
	let named = $state<PeopleMap>({ people: [] });
	// The first account's profile names a site the posts link to, and one its network checked.
	const profiled = accounts.map((account, at) => (at === 0 ? { ...account, sites: [sampleMore()[0].id, 'checked.example'], own: ['checked.example'] } : account));
</script>

<!-- Nothing grouped yet: the likely merges lead, then every account and site. -->
<Story name="Suggestions" asChild><PeopleEditor identities={accounts} bind:value={fresh} /></Story>
<!-- One person grouped. -->
<Story name="With people" asChild><PeopleEditor identities={accounts} bind:value={grouped} /></Story>
<!-- A person who has some of the accounts already: those stay plain, the new ones are green. Take one of theirs off and it turns red; type another name and it turns yellow. Pointing between two suggestions offers to accept all those above. -->
<Story name="Adding to a person" asChild><PeopleEditor identities={accounts} bind:value={partly} /></Story>
<!-- The fields also offer who the owner follows and the sites the posts link to: type "mika" or "paper" at the top. -->
<Story name="With follows and linked sites" asChild><PeopleEditor identities={accounts} more={sampleMore()} bind:value={offering} /></Story>
<!-- A site an account names in its own profile is suggested for it: "In their profile". -->
<Story name="Named in a profile" asChild><PeopleEditor identities={profiled} more={sampleMore()} bind:value={named} /></Story>
<Story name="No accounts" asChild><PeopleEditor identities={[]} value={{ people: [] }} /></Story>
<Story name="Phone width" asChild>
	<div style="width:22rem"><PeopleEditor identities={accounts} bind:value={narrow} /></div>
</Story>
