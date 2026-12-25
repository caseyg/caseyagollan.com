<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { PostsLayout, TagList, TagOutline } from '$lib/components/posts';
	import { Button, PageHeader } from '$lib/components/ui';
	import { ownerSignedIn } from '$lib/owner';
	import { page } from '$app/state';
	import { postsCrumb, TAGS_CRUMB } from '$lib/components/posts/trail';

	let { data }: { data: PageData } = $props();

	// The page is prerendered, so whether the owner is here is asked once it has loaded.
	let owner = $state(false);
	$effect(() => {
		const demo = page.url.hostname !== 'caseyagollan.com' && page.url.searchParams.get('owner') === 'demo';
		if (demo) owner = true;
		else void ownerSignedIn().then((signedIn) => (owner = signedIn));
	});
</script>

<svelte:head>
	<title>Tags - Casey Gollan</title>
	<meta name="description" content="Every tag on posts by Casey Gollan" />
	<meta property="og:title" content="Tags - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

{#snippet edit()}<Button size="sm" icon="pencil" href="/tags/edit{page.url.searchParams.get('owner') === 'demo' ? '?owner=demo' : ''}">Edit</Button>{/snippet}

<Nav currentPage="posts" />

<PostsLayout>
	<PageHeader trail={[postsCrumb('tags'), { ...TAGS_CRUMB, current: true }]} title="Tags" actions={owner ? edit : undefined} />
	<TagOutline tags={data.outline} />
	<TagList tags={data.tags} />
</PostsLayout>
