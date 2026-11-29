<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ChatVisits from './ChatVisits.svelte';
	import { visits } from './fixtures';

	const { Story } = defineMeta({ title: 'Chat/ChatVisits', component: ChatVisits, args: { visits } });
</script>

<!-- The pages a chat was written from and the tables it changed, most recent first; each goes back there with the chat beside it. -->
<Story name="Pages and tables" />

<Story name="One table" args={{ visits: visits.slice(0, 1) }} />

<Story name="Many, in a narrow space">
	{#snippet template()}<div style="max-width: 22rem"><ChatVisits visits={[...visits, ...visits.map((visit) => ({ ...visit, path: `${visit.path}again/` }))]} /></div>{/snippet}
</Story>
