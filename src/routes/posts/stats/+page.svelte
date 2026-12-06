<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, PostStatsLive } from '$lib/components/posts';
	import { PageHeader } from '$lib/components/ui';
	import { postsCrumb, STATS_CRUMB } from '$lib/components/posts/trail';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Stats - Casey Gollan</title>
	<meta name="description" content="Posts by Casey Gollan as numbers: how many, of what kind, how long and when" />
	<meta property="og:title" content="Stats - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width="full">
	<PageHeader trail={[postsCrumb('stats'), { ...STATS_CRUMB, current: true }]} title="Stats" />
	<PostStatsLive data={data.stats} built={data.built} people={data.people} />
</PostsLayout>
