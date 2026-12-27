<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, PostStatsLive } from '$lib/components/posts';
	import { Credit, PageHeader } from '$lib/components/ui';
	import { postsCrumb, STATS_CRUMB } from '$lib/components/posts/trail';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>Data - Casey Gollan</title>
	<meta name="description" content="Posts by Casey Gollan as numbers: how many, of what kind, how long and when" />
	<meta property="og:title" content="Data - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width="full">
	<PageHeader trail={[postsCrumb('stats'), { ...STATS_CRUMB, current: true }]} title="Data" />
	<PostStatsLive data={data.stats} built={data.built} />
	<Credit>Inspired by <a href="https://unsung.aresluna.org/_dashboard/">Unsung</a> and <a href="https://anisota.net/">Anisota</a></Credit>
</PostsLayout>
