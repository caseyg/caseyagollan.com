<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import { DraftHillLive, FeedMenu, PhotoGrid, PostFeed, PostsLayout } from '$lib/components/posts';
	import { PageHeader, Pagination } from '$lib/components/ui';
	import { postsCrumb } from '$lib/components/posts/trail';
	import { facetsHref } from '$lib/posts-filter';
	import type { Post } from '$lib/posts-types';

	// /posts/filter draws this page too, and adds `photos` when only photos are chosen.
	let { data }: { data: PageData & { photos?: Pick<Post, 'slug' | 'date' | 'photo'>[] } } = $props();

	const filtered = $derived(data.filterLabels.length > 0);
	const shownLabel = $derived(data.filterLabels.join(', '));
	// What is in effect, beside the menu that set it.
	const badge = $derived(data.filterLabels.length > 2 ? `${data.filterLabels.length} filters` : shownLabel || undefined);
	const pageHref = (page: number) => facetsHref(data.facets, page);
</script>

<svelte:head>
	<title>{filtered ? shownLabel : 'Posts'}{data.page > 1 ? ` - Page ${data.page}` : ''} - Casey Gollan</title>
	<meta name="description" content="Posts, notes, and bookmarks by Casey Gollan" />
	<meta property="og:title" content="Posts - Casey Gollan" />
	<meta property="og:type" content="website" />
	{#if filtered}<meta name="robots" content="noindex, follow" />{/if}
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout width={data.photos ? 'full' : 'reading'}>
	<PageHeader
		trail={[{ ...postsCrumb(filtered ? undefined : 'all', badge), current: true }]}
		title={filtered ? shownLabel : 'Posts'}
	>
		{#snippet pinned()}<FeedMenu />{/snippet}
	</PageHeader>
	{#if !filtered && data.page === 1}<DraftHillLive collapsible />{/if}
	{#if data.totalPosts === 0}
		<p class="empty">No posts match these filters.</p>
	{/if}
	{#if data.photos?.length}
		<PhotoGrid posts={data.photos} label={shownLabel} />
	{:else}
		<PostFeed postsByDay={data.postsByDay} />
	{/if}
	<Pagination
		label="Posts pagination"
		page={data.page}
		totalPages={data.totalPages}
		href={pageHref}
	/>
</PostsLayout>

<style>
	.empty {
		color: var(--text-muted);
	}
</style>
