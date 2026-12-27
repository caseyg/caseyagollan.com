<script lang="ts">
	import type { GalleryItem } from '$lib/media-gallery';
	import { getPostPermalink, type Post } from '$lib/posts-types';
	import MediaGrid from './MediaGrid.svelte';

	interface Props {
		/** Posts newest first; each shows its first photo. Posts without photos are left out. */
		posts: Pick<Post, 'slug' | 'date' | 'photo'>[];
		label?: string;
	}

	let { posts, label = 'Photos' }: Props = $props();

	const items = $derived(
		posts
			.filter((post) => post.photo?.length)
			.map((post): GalleryItem => {
				const { url: src, alt, width, height } = post.photo![0];
				return { src, alt, width, height, count: post.photo!.length, href: getPostPermalink(post), date: post.date.slice(0, 10) };
			})
	);
</script>

<!-- A full-width waterfall of photo posts, one tile each, linking to its post. -->
<MediaGrid {items} {label} />
