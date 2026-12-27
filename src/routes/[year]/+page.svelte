<script lang="ts">
	import type { PageData, Snapshot } from './$types';
	import type { ListPlace } from '$lib/components/ui';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, DateArchiveHeader, PostStream, ListPagination } from '$lib/components/posts';

	let { data }: { data: PageData } = $props();

	// Coming back from a post, or reloading, finds the same post in the same place.
	let stream = $state<PostStream>();
	export const snapshot: Snapshot<ListPlace | undefined> = { capture: () => stream?.capture(), restore: (place) => stream?.restore(place) };
</script>

<svelte:head>
	<title>{data.year} - Casey Gollan</title>
	<meta name="description" content="Posts from {data.year} by Casey Gollan" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<DateArchiveHeader year={data.year} count={data.totalPosts} />
	{#key data.year}<PostStream bind:this={stream} posts={data.postsByDay.flatMap(([, posts]) => posts)} facets={data.pages?.facets} />{/key}
	<noscript><ListPagination pages={data.pages} /></noscript>
</PostsLayout>
