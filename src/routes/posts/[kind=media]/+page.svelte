<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { ArchiveHeader, MediaBar, MediaGrid, PostsLayout } from '$lib/components/posts';
	import { Pagination } from '$lib/components/ui';
	import { MEDIA_ICONS, mediaHref } from '$lib/media-gallery';
	import { OWN_LABEL } from '$lib/posts-filter';

	let { data }: { data: PageData } = $props();

	const title = $derived(`${data.title}${data.own ? ` ${OWN_LABEL}` : ''}`);
</script>

<svelte:head>
	<title>{title}{data.page > 1 ? ` - Page ${data.page}` : ''} - Casey Gollan</title>
	<meta name="description" content="{data.title} in Casey Gollan’s posts" />
	<meta property="og:title" content="{title} - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width="full">
	<ArchiveHeader title={data.title} icon={MEDIA_ICONS[data.kind]} count={data.total} countOf={data.kind} />
	<MediaBar current={data.kind} own={data.own} />
	<MediaGrid items={data.items} label={title} />
	<Pagination label="{data.title} pagination" page={data.page} totalPages={data.totalPages} href={(page) => mediaHref(data.kind, data.own, page)} />
</PostsLayout>
