<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import { GALLERY_PAGE, galleryPlan, type GalleryItem } from '$lib/media-gallery';
	import MediaBar from './MediaBar.svelte';
	import MediaWall from './MediaWall.svelte';
	import PostsLayout from './PostsLayout.svelte';

	const { Story } = defineMeta({ title: 'Posts/MediaWall', component: MediaWall, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const all: GalleryItem[] = Array.from({ length: 2000 }, (_, i) => {
		const date = `${2026 - Math.floor(i / 240)}-${String(12 - (Math.floor(i / 20) % 12)).padStart(2, '0')}-${String(20 - (i % 20)).padStart(2, '0')}`;
		return { src: i % 2 ? '/author-avatar.webp' : '/sisu.gif', width: 200, height: 140 + ((i * 37) % 160), alt: `Picture ${i + 1}`, href: `/${date.replaceAll('-', '/')}/post-${i}/`, date, ...(i % 3 ? {} : { by: 'Someone Else' }) };
	});
	const few = all.slice(0, 5).map((item) => ({ ...item, video: true as const }));
	const load = async (page: number) => {
		await new Promise((done) => setTimeout(done, 400));
		return all.slice((page - 1) * GALLERY_PAGE, page * GALLERY_PAGE);
	};
</script>

<Story asChild name="AllImages">
	<PostsLayout width="full">
		<MediaBar current="images" />
		<MediaWall {...galleryPlan(all)} items={all.slice(0, GALLERY_PAGE)} {load} label="All images" />
	</PostsLayout>
</Story>

<!-- All from one month, so there is nothing to scrub through. -->
<Story asChild name="A few videos">
	<PostsLayout width="full">
		<MediaBar current="videos" />
		<MediaWall {...galleryPlan(few)} items={few} {load} label="All videos" />
	</PostsLayout>
</Story>
