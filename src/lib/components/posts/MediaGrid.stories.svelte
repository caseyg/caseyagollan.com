<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { GalleryItem } from '$lib/media-gallery';
	import ArchiveHeader from './ArchiveHeader.svelte';
	import MediaBar from './MediaBar.svelte';
	import MediaGrid from './MediaGrid.svelte';
	import PostsLayout from './PostsLayout.svelte';

	const { Story } = defineMeta({ title: 'Posts/MediaGrid', component: MediaGrid, parameters: { layout: 'fullscreen' } });

	const items: GalleryItem[] = Array.from({ length: 12 }, (_, i) => ({
		src: i % 2 ? '/author-avatar.webp' : '/sisu.gif',
		alt: `Picture ${i + 1}`,
		href: `/2026/01/${String(28 - i).padStart(2, '0')}/post-${i + 1}/`,
		date: `2026-01-${String(28 - i).padStart(2, '0')}`,
		...(i % 3 === 1 ? { by: 'Someone Else' } : { own: true as const })
	}));
	const videos = items.slice(0, 5).map((item) => ({ ...item, video: true as const }));
</script>

<Story asChild name="AllImages">
	<PostsLayout width="full">
		<ArchiveHeader title="All images" icon="🖼️" count={items.length} countOf="images" />
		<MediaBar current="images" />
		<MediaGrid {items} label="All images" />
	</PostsLayout>
</Story>

<Story asChild name="AllVideos">
	<PostsLayout width="full">
		<ArchiveHeader title="All videos" icon="🎞️" count={videos.length} countOf="videos" />
		<MediaBar current="videos" />
		<MediaGrid items={videos} label="All videos" />
	</PostsLayout>
</Story>
