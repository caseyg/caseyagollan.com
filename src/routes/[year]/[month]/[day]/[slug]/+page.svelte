<script lang="ts">
	import type { PageData } from './$types';
	import Nav from '$lib/components/Nav.svelte';
	import Webmentions from '$lib/components/Webmentions.svelte';
	import HCard from '$lib/components/HCard.svelte';
	import { fediverseHandle } from '$lib/identity';
	import { jsonLdScript, postJsonLd } from '$lib/json-ld';
	import { PostsLayout, DateArchiveHeader, PostMeta, PostTitle, PostContent, PostMedia, PostDetails, NoteCard, RespondBar } from '$lib/components/posts';

	import { getPostAction } from '$lib/utils/post-details';
	import { renderContentSync } from '$lib/utils/renderContent';
	import { articleLead } from '$lib/post-lead';

	let { data }: { data: PageData } = $props();
	const creator = fediverseHandle();
	// An article's attached pictures go above its title, and out of its text.
	const lead = $derived(articleLead(data.post));

	const permalink = `/${data.year}/${data.month}/${data.day}/${data.post.slug}/`;
	// The description is the post's visible text, not its Markdown or HTML source.
	const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
	const plain = (html: string) => html.replace(/<[^>]*>/g, ' ')
		.replace(/&#x([0-9a-f]+);|&#(\d+);|&(amp|lt|gt|quot|nbsp);/gi, (match, hex: string, dec: string, name: string) => hex || dec ? String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10)) : entities[name.toLowerCase()] ?? match)
		.replace(/\s+/g, ' ').trim();
	const description = $derived(data.post.summary || plain(renderContentSync(data.post.content, data.post.contentFormat)).slice(0, 160));
	// Recipes keep their full steps; other posts use the short description.
	const jsonLd = $derived(jsonLdScript(postJsonLd(lead.photos.length ? { ...data.post, photo: lead.photos } : data.post, { url: `https://caseyagollan.com${permalink}`, description: data.post.type === 'recipe' ? plain(renderContentSync(data.post.content, data.post.contentFormat)) : description })));
</script>

<svelte:head>
	<meta name="publishing-revision" content={data.revision} />
	<title>{data.post.title || data.post.type} - Casey Gollan</title>
	<meta name="description" content={description} />
	<link rel="canonical" href="https://caseyagollan.com{permalink}" />
	<!-- Mastodon credits links to this post to the author's account. -->
	{#if creator}<meta name="fediverse:creator" content={creator} />{/if}
	<!-- schema.org for search engines; the page's microformats carry the same data for IndieWeb tools. -->
	{@html jsonLd}
</svelte:head>

<Nav currentPage="posts" />

<PostsLayout>
	<DateArchiveHeader year={data.year} month={data.month} day={data.day} parent />

	<article class="{data.post.microformatType ?? 'h-entry'} post">
		<HCard variant="author" />

		<PostMedia photos={lead.photos} lead />

		<PostMeta
			type={data.post.type}
			date={data.post.date}
			{permalink}
			syndication={data.post.syndication}
			category={data.post.category}
			action={getPostAction(data.post)}
		/>

		<PostTitle post={data.post} context="page" />

		{#if data.post.type === 'note' || data.post.type === 'reply'}
			<PostDetails post={data.post} />
			<NoteCard post={data.post} />
		{:else}
			<PostMedia photos={lead.photos.length ? undefined : data.post.photo} videos={data.post.video} audio={data.post.audio} />
			<PostDetails post={data.post} />
			{#if data.post.summary}<p class="p-summary">{data.post.summary}</p>{/if}

			<PostContent content={lead.content} format={data.post.contentFormat} />
		{/if}

		<RespondBar url="https://caseyagollan.com{permalink}" title={data.post.title} syndication={data.post.syndication} />

		<Webmentions url={permalink} previous={data.post.previousUrls} />
	</article>
</PostsLayout>

<style>
	.post {
		margin-bottom: var(--space-6);
	}

	.p-summary {
		margin: 0 0 var(--space-4);
		color: var(--text-secondary);
		font-size: var(--fs-lg);
		line-height: var(--lh-normal);
		text-wrap: pretty;
	}
</style>
