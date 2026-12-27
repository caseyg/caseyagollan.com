<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SearchPick from './SearchPick.svelte';

	const { Story } = defineMeta({ title: 'UI/SearchPick', component: SearchPick });
</script>

<script lang="ts">
	const items = [
		{ value: 'draft:1', label: 'Favorite slop of 2026', icon: 'drafts' as const, group: 'Drafts' },
		{ value: '/tags/ai/', label: '#ai', icon: 'list-ordered' as const, group: 'Series' },
		{ value: '/tags/indieweb/', label: '#indieweb', icon: 'hash' as const, group: 'Tags' },
		{ value: '/2026/12/06/stealing-fonts/', label: 'Stealing fonts from AI labs', icon: 'article' as const, group: 'Posts' }
	];
	let picked = $state('');
</script>

<!-- Type "ai" or "fo" to find things; choosing one empties the field. -->
<Story name="Searching">
	<div style="max-width: 28rem; display: grid; gap: 1rem;">
		<SearchPick label="Add related" {items} onpick={(value) => (picked = value)} />
		{#if picked}<p>Picked {picked}</p>{/if}
	</div>
</Story>

<!-- The likeliest choices are listed before anything is typed, and what is typed can be made as something new. -->
<Story name="Likely choices and something new">
	<div style="max-width: 28rem; display: grid; gap: 1rem;">
		<SearchPick label="Add to outline" placeholder="Add to outline…" icon="plus" {items} idle={items.slice(0, 2)} create="New draft" createIcon="drafts" onpick={(value) => (picked = value)} oncreate={(text) => (picked = `new: ${text}`)} />
		{#if picked}<p>Picked {picked}</p>{/if}
	</div>
</Story>
