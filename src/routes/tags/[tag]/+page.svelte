<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostFeed, DropdownArchiveHeader, PostsLayout, FeedMenu, TagIntro } from '$lib/components/posts';

	let { data }: { data: PageData } = $props();
	const summary = $derived(data.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200));
</script>

<svelte:head>
	<title>#{data.name} - Casey Gollan</title>
	<meta name="description" content={summary || `Posts tagged #${data.name} by Casey Gollan`} />
	<meta property="og:title" content="#{data.name} - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<DropdownArchiveHeader current="#{data.name}" options={data.allTags} count={data.totalPosts} parents={data.parents}>
		{#snippet pinned()}<FeedMenu feeds={data.feeds.feeds} scope="#{data.name}" />{/snippet}
	</DropdownArchiveHeader>
	<TagIntro description={data.description} children={data.children} />
	<PostFeed postsByDay={data.postsByDay} activeTag={data.tag} />
</PostsLayout>
