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
<!-- A suggestion for someone new: all of it would be added. -->
<Story name="Suggestion" asChild>
	<PersonCard name="Ada Okafor" nameChange="added" members={members.slice(0, 2).map((member) => ({ ...member, change: 'added' as const }))} note="Same handle, Same name">
		{#snippet actions()}
			<Button variant="icon" size="sm" icon="close" label="Not the same person" />
			<Button size="sm">Accept</Button>
		{/snippet}
	</PersonCard>
</Story>
<!-- A suggestion for a person already there: plain stays, green is added, yellow changed, red removed. Pressing a red one puts it back. -->
<Story name="Suggestion for a person" asChild>
	<PersonCard name="Ada N. Okafor" was="Ada Okafor" nameChange="changed" members={[members[0], { ...members[1], change: 'removed' }, { ...members[2], change: 'added' }]} onremove={() => {}} note="Same handle">
		{#snippet actions()}
			<Button variant="icon" size="sm" icon="close" label="Not the same person" />
			<Button size="sm">Accept</Button>
		{/snippet}
	</PersonCard>
</Story>
<Story name="Phone width" asChild>
	<div style="width:20rem">
		<PersonCard name="A person with a rather long name indeed" {members} onremove={() => {}} onadd={() => {}} note="Same handle">
			{#snippet actions()}<Button size="sm">Accept</Button>{/snippet}
		</PersonCard>
	</div>
</Story>
