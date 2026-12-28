<script lang="ts">
	import { tick } from 'svelte';
	import type { PageData, Snapshot } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { MediaGallery, PostsLayout } from '$lib/components/posts';
	import { PageHeader, Pagination } from '$lib/components/ui';
	import { lensCrumb, postsCrumb } from '$lib/components/posts/trail';
	import { tileLoader } from '$lib/gallery-tiles';
	import { mediaHref, tilesPath } from '$lib/media-gallery';
	import { OWN_LABEL } from '$lib/posts-filter';

	let { data }: { data: PageData } = $props();

	const load = $derived.by(() => {
		const { kind, own } = data;
		return tileLoader((page) => tilesPath(kind, own, page));
	});

	// The wall is its full height as soon as it is measured, so coming back from a post finds the same place.
	export const snapshot: Snapshot<number> = {
		capture: () => scrollY,
		restore: async (y) => {
			await tick();
			scrollTo({ top: y, behavior: 'instant' });
		}
	};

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
	<PageHeader trail={[postsCrumb(data.kind), lensCrumb(data.kind, { count: data.total, countOf: data.kind })]} title={data.title} />
	{#key `${data.kind} ${data.own}`}
		<MediaGallery current={data.kind} own={data.own} view={data.view} shapes={data.shapes} months={data.months} strips={data.strips} items={data.items} page={data.page} {load} label={title} />
	{/key}
	<noscript>
		<Pagination label="{data.title} pagination" page={data.page} totalPages={data.totalPages} href={(page) => mediaHref(data.kind, data.own, page)} />
	</noscript>
</PostsLayout>
