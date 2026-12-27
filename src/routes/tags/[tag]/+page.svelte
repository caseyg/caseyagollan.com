<script lang="ts">
	import type { PageData, Snapshot } from './$types';
	import type { ListPlace } from '$lib/components/ui';
	import Nav from '$lib/components/Nav.svelte';
	import { PostStream, DropdownArchiveHeader, FeedScope, PostsLayout, FeedMenu, SeriesShelf, TagIntroLive, TagSeriesLive, ListPagination } from '$lib/components/posts';

	import { ownerTagUses } from '$lib/owner-tag-uses';
	import type { TagUse } from '$lib/tag-tree';
	import { tagsMenuFor } from '$lib/components/posts/tags-menu.svelte';
	import { getPostPermalink } from '$lib/posts-types';
	import { TagPageEdit } from '$lib/tag-page-edit.svelte';

	let { data }: { data: PageData } = $props();
	const allTags = $derived(tagsMenuFor(data.name));

	// Coming back from a post, or reloading, finds the same post in the same place.
	let stream = $state<PostStream>();
	export const snapshot: Snapshot<ListPlace | undefined> = { capture: () => stream?.capture(), restore: (place) => stream?.restore(place) };
	// Drafts kept anywhere, for the owner: the build counts only the content repository's.
	let uses = $state<Record<string, TagUse> | null>(null);
	$effect(() => {
		void ownerTagUses().then((answer) => (uses = answer));
	});
	// Series under this tag are shown where its outline is, so their chips stay out of the header.
	const shelved = $derived(new Set(data.seriesUnder.map((one) => one.href)));
	const children = $derived((uses ? data.children.map((child) => ({ ...child, drafts: uses![child.key]?.drafts ?? child.drafts })) : data.children).filter((child) => !child.href || !shelved.has(child.href)));
	// What `?owner=demo` can put on the outline: the page's own posts.
	const demoCandidates = $derived(data.postsByDay.flatMap(([, posts]) => posts).map((post) => ({ ref: getPostPermalink(post), title: post.title || post.slug, href: getPostPermalink(post) })));
	// And what it can link as related: every tag, and those posts.
	const demoOthers = $derived([...allTags.map((one) => ({ ref: one.href, title: one.label, href: one.href, kind: 'tag' as const })), ...demoCandidates.map((one) => ({ ...one, kind: 'post' as const }))]);
	// One editor, in the header, for the tag and its outline: the outline under it follows along. A new one for each tag.
	const edit = $derived.by(() => (data.name, new TagPageEdit()));
	const summary = $derived(data.description.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 200));
</script>

<svelte:head>
	<title>#{data.name}{data.own ? ', by Casey' : ''} - Casey Gollan</title>
	{#if data.own}<meta name="robots" content="noindex, follow" />{/if}
	<meta name="description" content={summary || `Posts tagged #${data.name} by Casey Gollan`} />
	<meta property="og:title" content="#{data.name} - Casey Gollan" />
	<meta property="og:type" content="website" />
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<DropdownArchiveHeader current="#{data.name}" options={allTags} count={data.totalPosts || undefined} parents={data.parents}>
		{#snippet pinned()}{#if data.feeds.feeds.length}<FeedMenu feeds={data.feeds.feeds} scope="#{data.name}" />{/if}{/snippet}
		{#key data.name}<TagIntroLive name={data.name} description={data.description} {children} series={data.series} lines={data.outline} {edit} demoTags={allTags.map((one) => one.value)} demoParent={data.parents.at(-1)?.name} {demoCandidates} {demoOthers} />{/key}
	</DropdownArchiveHeader>
	{#key data.name}<TagSeriesLive tag={data.name} lines={data.outline} {edit} />{/key}
	<SeriesShelf series={data.seriesUnder} />
	{#if data.scope}<FeedScope row facets={{ ...data.scope, own: data.own || undefined }} href={(own) => `/tags/${encodeURIComponent(data.tag.toLowerCase())}/${own ? 'casey/' : ''}`} />{/if}
	{#key `${data.name} ${data.own}`}<PostStream bind:this={stream} posts={data.postsByDay.flatMap(([, posts]) => posts)} facets={data.pages?.facets} activeTag={data.tag} />{/key}
	<noscript><ListPagination pages={data.pages} /></noscript>
</PostsLayout>
