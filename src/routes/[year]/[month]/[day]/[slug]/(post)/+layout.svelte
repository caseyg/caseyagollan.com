<script lang="ts">
	import { inSeries } from '$lib/tag-outline';
	import type { Snippet } from 'svelte';
	import type { LayoutData } from './$types';
	import { page } from '$app/state';
	import Nav from '$lib/components/Nav.svelte';
	import Webmentions from '$lib/components/Webmentions.svelte';
	import HCard from '$lib/components/HCard.svelte';
	import { fediverseHandle } from '$lib/identity';
	import { jsonLdScript, postJsonLd } from '$lib/json-ld';
	import { videoMoments } from '$lib/video-moments';
	import { PostsLayout, DateArchiveHeader, PostMeta, PostTitle, PostContent, PostMedia, BookmarkVideo, PostDetails, NoteCard, RespondBar, PostHistory, SeriesNav, SeriesSidebar } from '$lib/components/posts';

	import { getPostAction } from '$lib/utils/post-details';
	import { renderContentSync } from '$lib/utils/renderContent';
	import { pageLead } from '$lib/post-lead';
	import { aiDisclosure } from '$lib/authorship';
	import { postAbout, postAiStatement, postUses } from '$lib/post-ai';
	import { postHeadline } from '$lib/post-facts';
	import { documentUri, isStandardDocument } from '$lib/atproto';
	import { COMPOSER_KINDS, isComposerKind } from '$lib/composer-kinds';

	let { data, children }: { data: LayoutData; children: Snippet } = $props();

	// The series the post is being read in (`…/slug/in/e-ink/`), none at its own address. The post is this
	// layout's, so going from one to another changes only what is around it.
	const context = $derived(page.data.context as string | undefined);

	// A post in a series: one line above it and a zone after it; on wide screens, the whole outline beside it too.
	// The outline is in the page from the start and hidden by CSS where there is no room, so the text never moves over for it.
	const ends = $derived(data.series.length > 0);
	const creator = fediverseHandle();
	// An article's Standard.site document on the site's AT Protocol repository, named before it is written.
	const atDocument = $derived(isStandardDocument(data.post) ? documentUri(data.post) : undefined);
	// An article's pictures from its metadata go above its title, unless its text already shows them.
	const lead = $derived(pageLead(data.post));

	// Words marked as an AI's, or a statement written on the post, give it its AI label.
	const ai = $derived(postAiStatement(data.post));
	// The same, in the W3C AI Content Disclosure report's terms, for the page's meta element and the article.
	const disclosure = $derived(aiDisclosure(renderContentSync(data.post.content, data.post.contentFormat), data.post.properties?.['ai-attribution']));
	const named = $derived({ ...(disclosure?.model && { 'ai-model': disclosure.model }), ...(disclosure?.provider && { 'ai-provider': disclosure.provider }) });

	// A post with no title is called by what it did ("Going to …", "Checked in at …"), else by its kind.
	const headline = $derived(postHeadline(data.post) ?? (isComposerKind(data.post.type) ? COMPOSER_KINDS[data.post.type].label : data.post.type));

	const permalink = $derived(`/${data.year}/${data.month}/${data.day}/${data.post.slug}/`);
	// The description is the post's visible text, not its Markdown or HTML source, and not its pictures' captions.
	const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', nbsp: ' ' };
	const plain = (html: string) => html.replace(/<figure[\s>][\s\S]*?<\/figure>/gi, ' ').replace(/<[^>]*>/g, ' ')
		.replace(/&#x([0-9a-f]+);|&#(\d+);|&(amp|lt|gt|quot|nbsp);/gi, (match, hex: string, dec: string, name: string) => hex || dec ? String.fromCodePoint(parseInt(hex ?? dec, hex ? 16 : 10)) : entities[name.toLowerCase()] ?? match)
		.replace(/\s+/g, ' ').trim();
	const description = $derived(data.post.summary || plain(renderContentSync(data.post.content, data.post.contentFormat)).slice(0, 160));
	// Recipes keep their full steps; other posts use the short description.
	const jsonLd = $derived(jsonLdScript(postJsonLd(data.post, { url: `https://caseyagollan.com${permalink}`, description: data.post.type === 'recipe' ? plain(renderContentSync(data.post.content, data.post.contentFormat)) : description })));
</script>

<svelte:head>
	<meta name="publishing-revision" content={data.revision} />
	<title>{headline} - Casey Gollan</title>
	<meta name="description" content={description} />
	<link rel="canonical" href="https://caseyagollan.com{permalink}" />
	<!-- Mastodon credits links to this post to the author's account. -->
	{#if disclosure}<meta name="ai-disclosure" content={disclosure.value} {...named} />{/if}
	{#if creator}<meta name="fediverse:creator" content={creator} />{/if}
	{#if atDocument}<link rel="site.standard.document" href={atDocument} />{/if}
	<!-- schema.org for search engines; the page's microformats carry the same data for IndieWeb tools. -->
	{@html jsonLd}
</svelte:head>

<Nav currentPage="posts" />

{#snippet seriesAside()}<SeriesSidebar series={data.series} current={permalink} {context} />{/snippet}

<PostsLayout aside={ends ? seriesAside : undefined} asideLabel="Series" asideNarrow="hidden">
	<DateArchiveHeader year={data.year} month={data.month} day={data.day} parent />

	<!-- Drawn anew for each post, so what one asked for as it opened (its responses) isn't left on the next. -->
	{#key permalink}
		<article class="{data.post.microformatType ?? 'h-entry'} post" {@attach videoMoments} {...disclosure && { 'ai-disclosure': disclosure.value }} {...named}>
			<HCard variant="author" />

			{#if ends}<SeriesNav series={data.series} {context} {permalink} size="mini" />{/if}

			<PostMedia photos={lead.above} lead />
			{#each lead.within as picture (picture.url)}<data class="u-featured" value={picture.url}></data>{/each}

			<!-- An article's versions can be scrubbed through (`PostHistory`); the slider swaps the title and words. -->
			<PostHistory post={data.post}>
				{#snippet children(shown, history)}
					<PostMeta
						type={data.post.type}
						date={data.post.date}
						{permalink}
						syndication={data.post.syndication}
						category={data.post.category}
						action={getPostAction(data.post)}
						{ai}
						about={postAbout(data.post)}
						uses={postUses(data.post)}
						counts={data.post.mentionCounts}
						{history}
					/>

					<PostTitle post={shown} context="page" />

					{#if data.post.type === 'note' || data.post.type === 'reply'}
						<PostDetails post={data.post} />
						<NoteCard post={shown} />
					{:else}
						<PostMedia photos={lead.above.length || lead.within.length ? undefined : data.post.photo} videos={data.post.video} audio={data.post.audio} />
						<BookmarkVideo post={data.post} />
						<PostDetails post={data.post} />
						{#if shown.summary}<p class="p-summary">{shown.summary}</p>{/if}

						<PostContent content={shown.content} format={shown.contentFormat} stated={data.post.properties?.['ai-attribution']} sizes={data.post.imageSizes} />
					{/if}
				{/snippet}
			</PostHistory>

			{#if ends}<SeriesNav series={data.series} {context} {permalink} />{/if}

			<RespondBar url="https://caseyagollan.com{permalink}" title={data.post.title} syndication={data.post.syndication} />

			<Webmentions url={permalink} previous={[...(data.post.previousUrls ?? []), ...data.series.map((one) => inSeries(permalink, one.tag))]} syndication={data.post.syndication} />
		</article>
	{/key}
</PostsLayout>

{@render children()}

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
