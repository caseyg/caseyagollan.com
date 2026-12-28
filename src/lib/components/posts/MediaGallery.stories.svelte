<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { galleryPlan, type GalleryItem } from '$lib/media-gallery';
	import TIMELINES from '$lib/data/timelens.json';
	import MediaGallery from './MediaGallery.svelte';

	const { Story } = defineMeta({ title: 'Posts/MediaGallery', component: MediaGallery, tags: ['!autodocs'], parameters: { layout: 'padded' } });
	const videos: GalleryItem[] = Object.entries(TIMELINES).slice(0, 12).map(([, timeline], i) => ({ src: i % 2 ? '/author-avatar.webp' : '/sisu.gif', video: true, timeline, width: 200, height: 140 + ((i * 37) % 160), href: '#', date: `2026-12-${28 - i}` }));
	const photos = videos.map(({ video: _, timeline: __, ...item }) => item);
	const load = () => [];
</script>

<!-- The switch in the bar shows the videos by their timelenses instead. -->
<Story name="Videos" args={{ current: 'video', ...galleryPlan(videos), items: videos, load, label: 'Videos' }} />
<Story name="Timelenses" args={{ current: 'videos', view: 'timelens', ...galleryPlan(videos), items: videos, load, label: 'All videos' }} />
<Story name="Photos" args={{ current: 'photo', ...galleryPlan(photos), items: photos, load, label: 'Photos' }} />
