<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { identities } from '$lib/people-stats';
	import { joinIdentities } from '$lib/people';
	import { sampleMore, sampleStats } from '$lib/storybook/post-stats';
	import MemberField from './MemberField.svelte';

	const { Story } = defineMeta({ title: 'People/MemberField', component: MemberField, tags: ['!autodocs'] });
	const known = joinIdentities(identities(sampleStats()), sampleMore());
	let added = $state<string[]>([]);
</script>

<!-- Takes a handle, a domain or an address. What is known is offered as it is typed: accounts the posts answer first, then sites by how often they are linked to, then accounts followed. -->
<Story name="With a button" asChild>
	<div style="width:28rem">
		<MemberField label="Add a handle or URL" button="Add" {known} onadd={(member) => void added.push(member)} />
		<p style="font-size:var(--fs-sm);color:var(--text-muted)">{added.join(', ')}</p>
	</div>
</Story>
<Story name="Enter alone" args={{ label: 'Add a handle or URL', known, onadd: () => {} }} />
<!-- Something that is no handle or address, or that is refused, marks the field. -->
<Story name="Refusing" args={{ label: 'Add a handle or URL', button: 'Add', known, onadd: () => false }} />
<Story name="Nothing known" args={{ label: 'Add a handle or URL', button: 'Add', onadd: () => {} }} />
