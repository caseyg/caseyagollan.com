<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import FoldIndex from './FoldIndex.svelte';
	import Heading from './Heading.svelte';

	const { Story } = defineMeta({ title: 'Primitives/FoldIndex', component: FoldIndex, tags: ['!autodocs'] });

	const items = [
		{ id: 'index-stats', title: 'Stats', figure: '3,966 posts' },
		{ id: 'index-days', title: 'Days', figure: '61 days', group: '2026' },
		{ id: 'index-voice', title: 'Voice', figure: '41 questions' }
	];
</script>

<!-- Shown from 64rem wide: the sections of a page with their headline figures, marking the one being read. -->
<Story asChild name="Beside sections">
	<div style="display:grid;grid-template-columns:minmax(0,16rem) minmax(0,1fr);gap:3rem;align-items:start">
		<FoldIndex label="Sections" {items} />
		<div style="display:grid;gap:60vh">
			{#each items as item (item.id)}<Heading id={item.id}>{item.title}</Heading>{/each}
		</div>
	</div>
</Story>
