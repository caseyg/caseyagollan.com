<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { DraftHillLive, FeedMenu, PostIndex, PostsLayout, PostsSwitch } from '$lib/components/posts';
	import { PageHeader } from '$lib/components/ui';
	import { postsCrumb } from '$lib/components/posts/trail';
	import type { IndexItem } from '$lib/post-index';

	let { data }: { data: PageData } = $props();

	let all = $state<IndexItem[]>();
	let query = $state('');
	let kinds = $state<string[]>([]);
	onMount(() => {
		fetch('/posts/index-data.json')
			.then((response) => (response.ok ? (response.json() as Promise<IndexItem[]>) : undefined))
			.then((items) => { if (items) all = items; })
			.catch(() => {});
	});
	const items = $derived(all ?? data.first);
</script>

<svelte:head>
	<title>Posts - Casey Gollan</title>
	<meta name="description" content="Posts, notes, and bookmarks by Casey Gollan" />
	<meta property="og:title" content="Posts - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<PageHeader trail={[{ ...postsCrumb('all'), current: true }]} title="Posts">
		{#snippet pinned()}<FeedMenu />{/snippet}
		{#snippet actions()}<PostsSwitch current="posts" />{/snippet}
	</PageHeader>
	<DraftHillLive collapsible />
	<PostIndex {items} label="Posts" filters={!!all} years bind:query bind:kinds />
</PostsLayout>
