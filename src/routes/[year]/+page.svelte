<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, DateArchiveHeader, PostFeed, ListPagination } from '$lib/components/posts';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>{data.year} - Casey Gollan</title>
	<meta name="description" content="Posts from {data.year} by Casey Gollan" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<DateArchiveHeader year={data.year} count={data.totalPosts} />
	<PostFeed postsByDay={data.postsByDay} />
	<ListPagination pages={data.pages} />
</PostsLayout>
