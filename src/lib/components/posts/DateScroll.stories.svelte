<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { GalleryItem } from '$lib/media-gallery';
	import DateScroll from './DateScroll.svelte';
	import MediaGrid from './MediaGrid.svelte';
	import PostsLayout from './PostsLayout.svelte';

	const { Story } = defineMeta({ title: 'Posts/DateScroll', component: DateScroll, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const all: GalleryItem[] = Array.from({ length: 240 }, (_, i) => {
		const date = `${2026 - Math.floor(i / 48)}-${String(12 - (Math.floor(i / 4) % 12)).padStart(2, '0')}-${String(20 - (i % 4)).padStart(2, '0')}`;
		return { src: i % 2 ? '/author-avatar.webp' : '/sisu.gif', width: 200, height: i % 3 ? 200 : 280, alt: `Picture ${i + 1}`, href: `/${date.replaceAll('-', '/')}/post-${i}/`, date };
	});
	const months = [...new Set(all.map((item) => item.date.slice(0, 7)))];
	let items = $state.raw(all.slice(0, 60));
</script>

<!-- Only the first 60 are there until the scrubber is taken hold of. -->
<Story asChild name="Default">
	<PostsLayout width="full">
		<DateScroll {months} onneed={async () => void (items = all)}><MediaGrid {items} label="Pictures" /></DateScroll>
	</PostsLayout>
</Story>
