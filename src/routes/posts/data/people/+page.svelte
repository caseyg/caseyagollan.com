<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PeopleStatsLive } from '$lib/components/people';
	import { PostsLayout } from '$lib/components/posts';
	import OwnerSignIn from '$lib/components/composer/OwnerSignIn.svelte';
	import { PageHeader } from '$lib/components/ui';
	import { PEOPLE_CRUMB, postsCrumb, STATS_CRUMB } from '$lib/components/posts/trail';

	let { data }: { data: PageData } = $props();
</script>

<svelte:head>
	<title>People - Stats - Casey Gollan</title>
	<meta name="robots" content="noindex" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width="full">
	{#if data.signedIn}
		<PageHeader trail={[postsCrumb('stats'), STATS_CRUMB, { ...PEOPLE_CRUMB, current: true }]} title="People" />
		<PeopleStatsLive data={data.stats} built={data.built} people={data.people} csrf={data.csrf} linked={data.linked} />
	{:else}
		<PageHeader trail={[postsCrumb('stats'), STATS_CRUMB, { ...PEOPLE_CRUMB, current: true }]} />
		<OwnerSignIn title="Sign in to see people" />
	{/if}
</PostsLayout>
