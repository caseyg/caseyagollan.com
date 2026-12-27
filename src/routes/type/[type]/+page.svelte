<script lang="ts">
	import type { PageData, Snapshot } from './$types';
	import type { ListPlace } from '$lib/components/ui';
	import Nav from '$lib/components/Nav.svelte';
	import { PostStream, PhotoGrid, MediaBar, ArchiveHeader, PostsLayout, FeedMenu, ListPagination } from '$lib/components/posts';

	let { data }: { data: PageData } = $props();

	// Coming back from a post, or reloading, finds the same post in the same place.
	let stream = $state<PostStream>();
	export const snapshot: Snapshot<ListPlace | undefined> = { capture: () => stream?.capture(), restore: (place) => stream?.restore(place) };

	function capitalizeFirst(str: string): string {
		return str.charAt(0).toUpperCase() + str.slice(1);
	}
</script>

<svelte:head>
	<title>{capitalizeFirst(data.typePlural)} - Casey Gollan</title>
	<meta name="description" content="{capitalizeFirst(data.typePlural)} by Casey Gollan" />
	<meta property="og:title" content="{capitalizeFirst(data.typePlural)} - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width={data.photos ? 'full' : 'reading'}>
	<ArchiveHeader title={capitalizeFirst(data.typePlural)} icon={data.typeIcon} count={data.totalPosts}>
		{#snippet pinned()}<FeedMenu feeds={data.feeds.feeds} scope={data.typePlural} />{/snippet}
	</ArchiveHeader>

	{#if data.type === 'photo' || data.type === 'video'}<MediaBar current={data.type} />{/if}
	{#if data.photos}
		<PhotoGrid posts={data.photos} />
	{:else}
		{#key data.type}<PostStream bind:this={stream} posts={data.postsByDay.flatMap(([, posts]) => posts)} facets={data.pages?.facets} showType={false} />{/key}
	{/if}
	{#if data.photos}<ListPagination pages={data.pages} />{:else}<noscript><ListPagination pages={data.pages} /></noscript>{/if}
</PostsLayout>
