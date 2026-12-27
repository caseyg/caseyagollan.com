<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData, Snapshot } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { FeedMenu, PostIndex, PostsLayout, PostsSwitch } from '$lib/components/posts';
	import { PageHeader, type ListPlace } from '$lib/components/ui';
	import { postsCrumb } from '$lib/components/posts/trail';
	import { editLinks, type IndexItem } from '$lib/post-index';
	import { ownerSignedIn } from '$lib/owner';

	let { data }: { data: PageData } = $props();

	let all = $state<IndexItem[]>();
	let query = $state('');
	let kinds = $state<string[]>([]);

	// Coming back from a post, or reloading, finds the same line in the same place, searched and filtered as it was.
	let list = $state<PostIndex>();
	export const snapshot: Snapshot<{ query: string; kinds: string[]; place?: ListPlace }> = {
		capture: () => ({ query, kinds: $state.snapshot(kinds), place: list?.capture() }),
		restore: (was) => {
			({ query, kinds } = was);
			list?.restore(was.place);
		}
	};

	// Signed in, each line opens the post's editor (Casey, 2026-12-07); `?owner=demo` off production too.
	let owner = $state(false);
	onMount(() => {
		if (location.hostname !== 'caseyagollan.com' && new URLSearchParams(location.search).get('owner') === 'demo') owner = true;
		else void ownerSignedIn().then((signedIn) => (owner = signedIn));
		fetch('/posts/index-data.json')
			.then((response) => (response.ok ? (response.json() as Promise<IndexItem[]>) : undefined))
			.then((items) => { if (items) all = items; })
			.catch(() => {});
	});
	const items = $derived(owner ? editLinks(all ?? data.first) : (all ?? data.first));
</script>

<svelte:head>
	<title>All posts, listed - Casey Gollan</title>
	<meta name="description" content="Posts, notes, and bookmarks by Casey Gollan" />
	<meta property="og:title" content="Posts - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<PageHeader trail={[{ ...postsCrumb('list'), current: true }]} title="List of posts">
		{#snippet pinned()}<FeedMenu />{/snippet}
		{#snippet actions()}<PostsSwitch current="posts" />{/snippet}
	</PageHeader>
	
	<PostIndex bind:this={list} {items} label="Posts" filters={!!all} years bind:query bind:kinds />
</PostsLayout>
