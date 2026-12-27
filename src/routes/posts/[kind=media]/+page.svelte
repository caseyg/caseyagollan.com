<script module lang="ts">
	/** The gallery last left, in this tab, so coming back to it needs nothing fetched. */
	let kept: { data: { kind: string; own: boolean; page: number }; items: import('$lib/media-gallery').GalleryItem[]; last: number } | undefined;
</script>

<script lang="ts">
	import { tick } from 'svelte';
	import type { PageData, Snapshot } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { DateScroll, MediaBar, MediaGrid, PostsLayout } from '$lib/components/posts';
	import { InfiniteScroll, PageHeader, Pagination } from '$lib/components/ui';
	import { lensCrumb, postsCrumb } from '$lib/components/posts/trail';
	import { addItems, mediaHref, morePath, type GalleryItem } from '$lib/media-gallery';
	import { OWN_LABEL } from '$lib/posts-filter';

	let { data }: { data: PageData } = $props();

	// What has been scrolled to: the page asked for, and those added under it since.
	let items = $derived<GalleryItem[]>(data.items);
	let first = $derived(data.page);
	let last = $derived(data.page);
	/** Coming back to a longer gallery: its tiles are put back before more are asked for. */
	let returning = $state(false);

	async function add(to: number) {
		const asked = data;
		const response = await fetch(morePath(asked.kind, asked.own, last + 1, to));
		if (!response.ok) throw new Error(`More ${asked.kind} returned ${response.status}`);
		const more = (await response.json()) as { items: GalleryItem[]; page: number };
		// The visitor may have moved to another gallery meanwhile.
		if (asked !== data) return;
		items = addItems(items, more.items);
		last = Math.max(last, more.page);
	}

	/** Everything there is not yet, for jumping to any month: what is above a `?page=2` too. */
	function addRest(): Promise<void> | undefined {
		if (first > 1) return addAll();
		if (last < data.totalPages) return add(data.totalPages);
	}

	async function addAll() {
		const asked = data;
		const response = await fetch(morePath(asked.kind, asked.own, 1, asked.totalPages));
		if (!response.ok) throw new Error(`All ${asked.kind} returned ${response.status}`);
		const all = (await response.json()) as { items: GalleryItem[]; page: number };
		if (asked !== data) return;
		({ items, page: last } = all);
		first = 1;
	}

	// Opening a post and coming back finds the same tiles in the same place.
	export const snapshot: Snapshot<{ last: number; y: number }> = {
		capture: () => {
			kept = { data, items, last };
			return { last, y: scrollY };
		},
		restore: async (was) => {
			if (was.last <= last) return;
			returning = true;
			try {
				if (kept?.last === was.last && kept.data.kind === data.kind && kept.data.own === data.own && kept.data.page === data.page) ({ items, last } = kept);
				else await add(Math.min(was.last, data.totalPages));
				await tick();
				await new Promise(requestAnimationFrame);
				scrollTo({ top: was.y, behavior: 'instant' });
			} catch {
				// Then it starts from the top, and scrolling asks again.
			} finally {
				returning = false;
			}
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
	<DateScroll months={data.months} onneed={addRest}>
		<MediaGrid {items} label={title} />
	</DateScroll>
	{#if last < data.totalPages && !returning}
		<InfiniteScroll label="Loading more {data.kind}" onmore={() => add(last + 1)} />
	{/if}
	<noscript>
		<Pagination label="{data.title} pagination" page={data.page} totalPages={data.totalPages} href={(page) => mediaHref(data.kind, data.own, page)} />
	</noscript>
</PostsLayout>
