<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { Button } from '$lib/components/ui';
	import PersonCard from './PersonCard.svelte';

	const { Story } = defineMeta({ title: 'People/PersonCard', component: PersonCard, tags: ['!autodocs'] });
	const members = [
		{ id: '@ada@example.social', label: '@ada@example.social', count: 212 },
		{ id: '@ada.bsky.social', label: '@ada.bsky.social', count: 41 },
		{ id: 'github.com/ada', label: 'github.com/ada', count: 3 }
	];
	let name = $state('Ada Okafor');
</script>

<!-- One person: a name, and their accounts and sites as chips. -->
<Story name="Person" asChild>
	<PersonCard bind:name {members} onremove={() => {}} onadd={() => {}} options={[{ id: 'ada.example.com', label: 'ada.example.com', count: 0, links: 4 }]}>
		{#snippet actions()}<Button variant="icon" size="sm" icon="ungroup" label="Ungroup Ada Okafor" />{/snippet}
	</PersonCard>
</Story>
<!-- A merge that is only suggested: what the accounts share, and the two answers. -->
<Story name="Suggestion" asChild>
	<PersonCard name="Ada Okafor" members={members.slice(0, 2)} note="Same handle, Same name">
		{#snippet actions()}
			<Button variant="icon" size="sm" icon="close" label="Not the same person" />
			<Button size="sm">Merge</Button>
		{/snippet}
	</PersonCard>
</Story>
<Story name="Phone width" asChild>
	<div style="width:20rem">
		<PersonCard name="A person with a rather long name indeed" {members} onremove={() => {}} onadd={() => {}} note="Same handle">
			{#snippet actions()}<Button size="sm">Merge</Button>{/snippet}
		</PersonCard>
	</div>
</Story>
