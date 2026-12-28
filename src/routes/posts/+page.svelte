<script lang="ts">
	import { tick } from 'svelte';
	import type { PageData, Snapshot } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { DraftHillLive, FeedMenu, FeedScope, MediaGallery, PostsBrowse, PostsLayout, PostStream } from '$lib/components/posts';
	import { PageHeader, Pagination, type ListPlace } from '$lib/components/ui';
	import { postsCrumb } from '$lib/components/posts/trail';
	import { facetsHref, PAGE_SIZE, wallTilesPath } from '$lib/posts-filter';
	import { tileLoader } from '$lib/gallery-tiles';
	import type { GalleryView, WallType } from '$lib/media-gallery';
	import type { PostWall } from '$lib/server/post-wall';

	// /posts/filter draws this page too, and adds `wall` when only photos or only videos are chosen.
	let { data }: { data: PageData & { wall?: PostWall & { type: WallType; view: GalleryView }; tagHome?: string } } = $props();

	// Coming back from a post, or reloading, finds the same post in the same place.
	let stream = $state<PostStream>();
	export const snapshot: Snapshot<ListPlace | number | undefined> = {
		capture: () => (stream ? stream.capture() : scrollY),
		restore: async (place) => {
			await tick();
			if (typeof place === 'number') scrollTo({ top: place, behavior: 'instant' });
			else stream?.restore(place);
		}
	};

	const filtered = $derived(data.filterLabels.length > 0);
	const shownLabel = $derived(data.filterLabels.join(', '));
	// What is in effect, beside the menu that set it.
	const badge = $derived(data.filterLabels.length > 2 ? `${data.filterLabels.length} filters` : shownLabel || undefined);
	// A tag's older pages lead back to the tag's own page, or its page of Casey's posts, as their first.
	const tagTop = $derived(data.tagHome ? `${data.tagHome}${data.facets.own ? 'casey/' : ''}` : undefined);
	const pageHref = (page: number) => (page === 1 && tagTop ? tagTop : facetsHref(data.facets, page));
	// The top of the feed: its first page with nothing chosen but, at most, "by Casey".
	const top = $derived(data.page === 1 && !data.facets.types.length && !data.facets.tags.length && !data.facets.years.length);
</script>

<svelte:head>
	<title>{filtered ? shownLabel : 'Posts'}{data.page > 1 ? ` - Page ${data.page}` : ''} - Casey Gollan</title>
	<meta name="description" content="Posts, notes, and bookmarks by Casey Gollan" />
	<meta property="og:title" content="Posts - Casey Gollan" />
	<meta property="og:type" content="website" />
	{#if filtered}<meta name="robots" content="noindex, follow" />{/if}
</svelte:head>

<Nav currentPage="posts" />

{#snippet pages()}<Pagination label="Posts pagination" page={data.page} totalPages={data.totalPages} href={pageHref} />{/snippet}

<PostsLayout width={data.wall ? 'full' : 'reading'}>
	<PageHeader
		trail={[{ ...postsCrumb(filtered ? undefined : 'all', badge), current: true }]}
		title={filtered ? shownLabel : 'Posts'}
	>
		{#snippet pinned()}<FeedMenu />{/snippet}
	</PageHeader>
	{#if top && data.browse}<PostsBrowse browse={data.browse} />{/if}
	<!-- The feed's own bar: the drafts on their hill, and beside their heading whose posts the feed shows. -->
	<div class="feed-head">
		{#if top}<div class="hill"><DraftHillLive collapsible /></div>{/if}
		{#if !data.wall}<div class="scope"><FeedScope facets={data.facets} href={data.tagHome ? (own) => (own ? (data.facets.own ? tagTop! : facetsHref({ ...data.facets, own: true })) : data.tagHome!) : undefined} /></div>{/if}
	</div>
	{#if data.totalPosts === 0}
		<p class="empty">No posts match these filters.</p>
	{/if}
	{#if data.wall}
		{@const { type, view, ...wall } = data.wall}
		{#key facetsHref(data.facets, data.page)}
			<MediaGallery current={type} {view} {...wall} page={data.page} load={tileLoader((page) => wallTilesPath(type, data.facets, page))} label={shownLabel} />
		{/key}
	{:else}
		{#key facetsHref(data.facets, data.page)}
			<PostStream bind:this={stream} posts={data.postsByDay.flatMap(([, posts]) => posts)} facets={data.totalPages > 1 ? data.facets : undefined} from={(data.page - 1) * PAGE_SIZE} />
		{/key}
	{/if}
	<noscript>{@render pages()}</noscript>
</PostsLayout>

<style>
	/* One row: the hill's button at the start, the switch at the end; the open chart runs on under both. */
	.feed-head {
		display: grid;
		grid-template-columns: minmax(0, 1fr) auto;
	}

	.hill {
		grid-area: 1 / 1 / 2 / -1;
		min-width: 0;
	}

	.scope {
		grid-area: 1 / 2;
		align-self: start;
		z-index: 1;
		/* As much room under it as under the folded hill, so the feed stays put when a visitor's hill turns out empty. */
		margin-block-end: var(--space-3);
	}

	.hill :global(.draft-hill) {
		margin-block-end: var(--space-3);
	}

	.empty {
		color: var(--text-muted);
	}
</style>
