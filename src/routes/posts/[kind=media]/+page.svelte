<script module lang="ts">
	import type { GalleryItem } from '$lib/media-gallery';

	/** Tiles already fetched in this tab, by their address, so coming back to a gallery finds them there. */
	const fetched = new Map<string, GalleryItem[]>();
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import type { PageData, Snapshot } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { MediaBar, MediaWall, PostsLayout } from '$lib/components/posts';
	import { PageHeader, Pagination } from '$lib/components/ui';
	import { lensCrumb, postsCrumb } from '$lib/components/posts/trail';
	import { mediaHref, tilesPath } from '$lib/media-gallery';
	import { OWN_LABEL } from '$lib/posts-filter';

	let { data }: { data: PageData } = $props();

	function load(page: number): GalleryItem[] | Promise<GalleryItem[]> {
		const path = tilesPath(data.kind, data.own, page);
		const had = fetched.get(path);
		if (had) return had;
		return fetch(path).then(async (response) => {
			if (!response.ok) throw new Error(`${path} returned ${response.status}`);
			const items = (await response.json()) as GalleryItem[];
			fetched.set(path, items);
			return items;
		});
	}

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
	<MediaBar current={data.kind} own={data.own} />
	{#key `${data.kind} ${data.own}`}
		<MediaWall shapes={data.shapes} months={data.months} items={data.items} page={data.page} {load} label={title} />
	{/key}
	<noscript>
		<Pagination label="{data.title} pagination" page={data.page} totalPages={data.totalPages} href={(page) => mediaHref(data.kind, data.own, page)} />
	</noscript>
</PostsLayout>
