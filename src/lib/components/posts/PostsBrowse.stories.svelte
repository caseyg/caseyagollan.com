<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostsBrowse from './PostsBrowse.svelte';
	import type { PostsBrowse as Browse } from '$lib/posts-browse';

	const browse: Browse = {
		series: [
			{ name: 'meta', published: 4, total: 6 },
			{ name: 'indieweb', published: 2, total: 5 },
			{ name: 'e-ink', published: 0, total: 3 },
			{ name: 'atmosphere', published: 1, total: 2 }
		],
		tags: [
			{ name: 'changelog', count: 14 },
			{ name: 'indieweb', count: 9 },
			{ name: 'reading', count: 6 },
			{ name: 'maps', count: 4 },
			{ name: 'ai', count: 3 }
		],
		tagCount: 26,
		photoYears: [2, 0, 14, 60, 212, 340, 180, 44, 12, 0, 3, 8, 21, 37, 131].map((count, at) => ({ year: String(2012 + at), count })),
		photoCount: 1064,
		// Pictures the stories have at hand stand in for the build's small copies.
		photos: ['/sisu.gif', '/author-avatar.webp', '/sisu.gif'].map((src, at) => ({ src: `${src}?${at}`, alt: '' })),
		kinds: ['article', 'note', 'reply', 'photo'],
		months: [3, 0, 5, 8, 2, 0, 0, 1, 4, 9, 14, 6, 3, 2, 0, 7, 11, 5, 4, 8, 12, 20, 16, 9].map((count, at) => [at % 4 ? 0 : 1, Math.ceil(count / 2), Math.floor(count / 3), at % 6 ? 0 : 2]),
		posts: 1250
	};
	const { Story } = defineMeta({ title: 'Posts/PostsBrowse', component: PostsBrowse, tags: ['!autodocs'] });
</script>

<!-- The other ways into the posts, over the feed on /posts. Each tile is one link. -->
<Story asChild name="Default">
	<div style="max-width:38rem"><PostsBrowse {browse} /></div>
</Story>
<!-- Two across on a phone. -->
<Story asChild name="Phone width" parameters={{ viewport: { defaultViewport: 'mobile1' } }}>
	<div style="max-width:22rem"><PostsBrowse {browse} /></div>
</Story>
<!-- Where the build made no small copies (a picture could not be fetched), photos per year show as squares. -->
<Story asChild name="Photo copies missing">
	<div style="max-width:38rem"><PostsBrowse browse={{ ...browse, photos: [{ src: '/thumbs/photos/not-there.jpg', alt: '' }] }} /></div>
</Story>
<!-- A site with no series or photos yet draws only the tiles it has something for. -->
<Story asChild name="No series or photos">
	<div style="max-width:38rem"><PostsBrowse browse={{ ...browse, series: [], photoYears: [], photoCount: 0, photos: [] }} /></div>
</Story>
<Story asChild name="Long names">
	<div style="max-width:38rem"><PostsBrowse browse={{ ...browse, series: [{ name: 'how-this-site-is-put-together', published: 11, total: 14 }, ...browse.series], tags: [{ name: 'a-very-long-tag-name-indeed', count: 40 }, ...browse.tags] }} /></div>
</Story>
