<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import LinkTile from './LinkTile.svelte';
	import SparkBars from './SparkBars.svelte';

	const { Story } = defineMeta({ title: 'Primitives/LinkTile', component: LinkTile, tags: ['!autodocs'] });
</script>

<!-- A way into another page as a small card: a glimpse of what is there, its name, how much of it there is. -->
<Story asChild name="With a glimpse">
	<div style="width:9rem"><LinkTile href="#" label="Stats" icon="📊" count={1250} unit="posts"><SparkBars values={[3, 0, 5, 8, 2, 0, 0, 1, 4, 9, 14, 6]} /></LinkTile></div>
</Story>
<Story asChild name="Name alone">
	<div style="width:9rem"><LinkTile href="#" label="List" icon="📋" /></div>
</Story>
<Story asChild name="Long name, narrow">
	<div style="width:6rem"><LinkTile href="#" label="Everything ever posted" count={12345}><SparkBars shape="cells" values={[1, 4, 9, 2, 0, 7]} /></LinkTile></div>
</Story>
<Story asChild name="A row of them">
	<div style="display:grid;grid-template-columns:repeat(3,9rem);gap:0.75rem">
		<LinkTile href="#" label="Photos" icon="📷" count={1064}><SparkBars shape="cells" values={[2, 0, 14, 60, 212, 340, 180, 44]} /></LinkTile>
		<LinkTile href="#" label="Tags" icon="🏷️" count={26} />
		<LinkTile href="#" label="Stats" icon="📊" count={1250}><SparkBars values={[3, 0, 5, 8, 2, 0, 0, 1, 4, 9, 14, 6]} /></LinkTile>
	</div>
</Story>
