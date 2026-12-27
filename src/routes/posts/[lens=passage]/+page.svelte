<script lang="ts">
	import type { PageData, Snapshot } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PassagesLive, PostsLayout } from '$lib/components/posts';
	import { PageHeader, type ListPlace } from '$lib/components/ui';
	import { lensCrumb, postsCrumb } from '$lib/components/posts/trail';
	import { findLens } from '$lib/lenses';

	let { data }: { data: PageData } = $props();

	const title = $derived(findLens(data.lens)!.label);

	// Coming back from a post, or reloading, finds the same line in the same place.
	let list = $state<PassagesLive>();
	export const snapshot: Snapshot<ListPlace | undefined> = { capture: () => list?.capture(), restore: (place) => list?.restore(place) };
</script>

<svelte:head>
	<title>{title} - Casey Gollan</title>
	<meta name="description" content="{title} from every post on Casey Gollan’s site" />
	<meta property="og:title" content="{title} - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<PageHeader trail={[postsCrumb(data.lens), lensCrumb(data.lens)]} {title} />
	{#key data.lens}<PassagesLive bind:this={list} kind={data.lens} first={data.first} more={data.more} />{/key}
</PostsLayout>
