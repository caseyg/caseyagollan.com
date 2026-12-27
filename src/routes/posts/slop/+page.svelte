<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, SlopIndex } from '$lib/components/posts';
	import { PageHeader } from '$lib/components/ui';
	import { lensCrumb, postsCrumb } from '$lib/components/posts/trail';
	import { findLens } from '$lib/lenses';

	let { data }: { data: PageData } = $props();

	const title = findLens('slop')!.label;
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
	<SlopIndex items={data.items} />
</PostsLayout>
