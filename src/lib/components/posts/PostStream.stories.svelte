<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import type { Post } from '$lib/posts-types';
	import PostsLayout from './PostsLayout.svelte';
	import PostStream from './PostStream.svelte';

	const { Story } = defineMeta({ title: 'Posts/PostStream', component: PostStream, tags: ['!autodocs'], parameters: { layout: 'fullscreen' } });

	const posts: Post[] = Array.from({ length: 400 }, (_, i) => {
		const date = `${2026 - Math.floor(i / 96)}-${String(12 - (Math.floor(i / 8) % 12)).padStart(2, '0')}-${String(20 - (i % 8)).padStart(2, '0')}`;
		return { slug: `note-${i}`, type: 'note', date: `${date}T12:00:00-05:00`, content: `Note ${i + 1}. ${'A few more words. '.repeat((i * 5) % 30)}`, contentFormat: 'markdown' } as Post;
	});
</script>

<Story asChild name="Years of posts"><PostsLayout><PostStream {posts} /></PostsLayout></Story>

<!-- Too short to need the scrubber. -->
<Story asChild name="A few"><PostsLayout><PostStream posts={posts.slice(0, 3)} /></PostsLayout></Story>
