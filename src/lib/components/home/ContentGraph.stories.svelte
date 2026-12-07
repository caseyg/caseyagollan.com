<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import ContentGraph from './ContentGraph.svelte';
	import HomeTile from './HomeTile.svelte';

	const { Story } = defineMeta({ title: 'Site/ContentGraph', component: ContentGraph, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	type V = { text: string; hub?: boolean };
	const items = [
		{ key: 'casey', value: { text: 'Hi, I’m Casey!' }, center: true },
		{ key: 'tech', value: { text: 'Technology', hub: true } },
		{ key: 'work', value: { text: 'Work', hub: true } },
		{ key: 'a', value: { text: 'Stealing fonts from AI labs' } },
		{ key: 'b', value: { text: 'Question for #indieweb folks who POSSE' } },
		{ key: 'c', value: { text: 'Cooperatives can do things that don’t scale' } }
	];
	const edges: [string, string][] = [['casey', 'tech'], ['casey', 'work'], ['tech', 'a'], ['tech', 'b'], ['work', 'c']];
</script>

<Story name="Laid out">
	<div style="padding: 2rem;">
		<ContentGraph {items} {edges} label="Pieces">
			{#snippet item(value: V)}
				{#if value.hub}<span style="background: blue; padding: 0.2em 0.5em;">{value.text}</span>{:else}<div style="width: 16rem;"><HomeTile><p>{value.text}</p></HomeTile></div>{/if}
			{/snippet}
		</ContentGraph>
	</div>
</Story>
