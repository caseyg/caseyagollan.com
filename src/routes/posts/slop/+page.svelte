<script lang="ts">
	import { onMount } from 'svelte';
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, SlopIndex } from '$lib/components/posts';
	import { PageHeader } from '$lib/components/ui';
	import { lensCrumb, postsCrumb } from '$lib/components/posts/trail';
	import { findLens } from '$lib/lenses';
	import type { IndexItem } from '$lib/post-index';
	import { withPreAi } from '$lib/slop';

	let { data }: { data: PageData } = $props();

	const title = findLens('slop')!.label;

	let all = $state.raw<IndexItem[]>();
	const items = $derived(withPreAi(data.stated, all ?? data.first));
	onMount(() => {
		fetch('/posts/index-data.json')
			.then((response) => (response.ok ? (response.json() as Promise<IndexItem[]>) : undefined))
			.then((index) => { if (index) all = index; })
			.catch(() => {});
	});
</script>

<svelte:head>
	<title>{title} - Casey Gollan</title>
	<meta name="description" content="How much of each post on Casey Gollan’s site an AI wrote, and which model" />
	<meta property="og:title" content="{title} - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<PageHeader trail={[postsCrumb('slop'), lensCrumb('slop')]} {title} />
	<SlopIndex {items} preTotal={data.preTotal} />
</PostsLayout>
