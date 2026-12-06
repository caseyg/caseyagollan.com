<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PeopleStatsLive } from '$lib/components/people';
	import { PostsLayout } from '$lib/components/posts';
	import { PageHeader } from '$lib/components/ui';
	import { PEOPLE_CRUMB, postsCrumb, STATS_CRUMB } from '$lib/components/posts/trail';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>People - Stats - Casey Gollan</title>
	<meta name="description" content="Whose posts Casey Gollan likes, reposts and answers, as numbers" />
	<meta property="og:title" content="People - Stats - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width="full">
	<PageHeader trail={[postsCrumb('stats'), STATS_CRUMB, { ...PEOPLE_CRUMB, current: true }]} title="People" />
	<PeopleStatsLive data={data.stats} built={data.built} people={data.people} />
</PostsLayout>
