<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import SeriesArranger from './SeriesArranger.svelte';

	const { Story } = defineMeta({ title: 'Site/SeriesArranger', component: SeriesArranger, tags: ['!autodocs'], parameters: { docs: { story: { height: '420px' } } } });
</script>

<script lang="ts">
	import { cleanTagTree } from '$lib/tag-tree';

	const series = [
		{ key: 'meta', name: 'meta', progress: { published: 2, total: 5 } },
		{ key: 'ai', name: 'ai', progress: { published: 0, total: 3 } },
		{ key: 'indieweb', name: 'IndieWeb', progress: { published: 4, total: 4 } },
		{ key: 'a-tag-with-a-very-long-name-that-has-to-wrap', name: 'a-tag-with-a-very-long-name-that-has-to-wrap', progress: { published: 1, total: 12 } }
	];
	let fresh = $state(cleanTagTree({}));
	let arranged = $state(cleanTagTree({ series: { shown: ['indieweb', 'meta'], more: ['a-tag-with-a-very-long-name-that-has-to-wrap'], hidden: ['ai'] } }));
</script>

<!-- Every series shown until it is dragged past Show more or Hidden. With the keyboard: Space on a grip, the arrows, Space. -->
<Story asChild name="Nothing arranged yet">
	<SeriesArranger bind:value={fresh} {series} />
</Story>

<!-- One behind Show more and one hidden, which its eye brings back. -->
<Story asChild name="Arranged">
	<SeriesArranger bind:value={arranged} {series} />
</Story>
