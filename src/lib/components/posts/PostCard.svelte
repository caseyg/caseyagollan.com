<script lang="ts">
	import HCard from '$lib/components/HCard.svelte';
	import NoteCard from './NoteCard.svelte';
	import PostDetails from './PostDetails.svelte';
	import PostMeta from './PostMeta.svelte';
	import PostTitle from './PostTitle.svelte';
	import { Button } from '$lib/components/ui';
	import PostContent from './PostContent.svelte';
	import PostMedia from './PostMedia.svelte';
	import BookmarkVideo from './BookmarkVideo.svelte';
	import type { Post } from '$lib/posts-types';
	import { getPostPermalink, postAnchors } from '$lib/posts-types';
	import { getPostAction } from '$lib/utils/post-details';
	import { articleLead } from '$lib/post-lead';
	import { postPreview } from '$lib/post-preview';
	import { imageShape, type ImageSize } from '$lib/image-size';
	import { postAbout, postAiStatement, postUses } from '$lib/post-ai';

	interface Props {
		post: Post;
		showType?: boolean;
		activeTag?: string;
		/** For a short list beside other things, such as the homepage's: pictures are thumbnails and an article's summary is three lines. */
		compact?: boolean;
		/** The one post a page leads with, such as the homepage's newest article: a large title and a longer summary. */
		featured?: boolean;
	}

	let { post, showType = true, activeTag, compact = false, featured = false }: Props = $props();

	const permalink = $derived(getPostPermalink(post));
	const isArticle = $derived(post.type === 'article');
	const anchors = $derived(postAnchors(post));
	const lead = $derived(articleLead(post));
	// The picture's shape decides where it goes: a wide one above the words, any other beside them.
	// Its size comes with the post when the build could measure it, else from the browser once it has the picture.
	let seen = $state<{ url: string; size: ImageSize }>();
	const shape = $derived(imageShape(lead[0]?.width ? lead[0] : seen?.url === lead[0]?.url ? seen?.size : undefined));
	const above = $derived(shape === 'wide');
	// On a page that sets posts side by side, a post's links out and counts keep to the post: after an article's date, or in a note card's footer, not at the right edge of the meta line.
	const beside = $derived(compact || featured);
</script>

<article class="{post.microformatType ?? 'h-entry'} post" class:has-thumb={lead.length > 0 && !above} class:has-banner={lead.length > 0 && above} class:compact class:featured>
	{#each anchors as id (id)}<span {id} class="anchor" aria-hidden="true"></span>{/each}
	<HCard variant="author" />

	{#snippet picture()}<a href={permalink} class="thumb" tabindex="-1" aria-hidden="true"><PostMedia photos={lead.slice(0, 1)} lead thumb={!above} banner={above} onsize={(size, item) => (seen = { url: item.url, size })} /></a>{/snippet}
	{#if lead.length && !above}{@render picture()}{/if}

	<PostMeta
		type={post.type}
		date={post.date}
		{permalink}
		syndication={post.syndication}
		{showType}
		category={post.category}
		{activeTag}
		indexActivities={post.indexActivities}
		action={getPostAction(post)}
		ai={postAiStatement(post)}
		about={postAbout(post)}
		uses={postUses(post)}
		packed={beside}
		counts={post.mentionCounts}
	/>
	{#if lead.length && above}{@render picture()}{/if}

	<PostTitle {post} href={post.type === 'bookmark' ? undefined : permalink} size={featured ? 'display' : 'subtitle'} />

	<PostDetails {post} brief />
	{#if post.indexActivities}
		<details class="activity-sources">
			<summary>{post.indexActivities.length} activities</summary>
			<ul>
				{#each post.indexActivities as activity (activity.permalink)}
					<li><a href={activity.permalink}>{activity.type === 'like' ? 'Liked' : 'Reposted'}{activity.author ? ` ${activity.author}’s post` : ''}{activity.network ? ` on ${activity.network}` : ''}</a> · {activity.dateSource === 'original-post' ? 'post dated ' : ''}<time datetime={activity.date}>{activity.date.slice(0, 10)}</time></li>
				{/each}
			</ul>
		</details>
	{/if}
	{#if post.summary && !isArticle && post.type !== 'note' && post.type !== 'reply'}<p class="p-summary">{post.summary}</p>{/if}
	{#if isArticle}
		<p class="p-summary preview">
			{post.summary || postPreview(post.content, featured ? 420 : 280)}
		</p>
		<Button href={permalink} size="sm" class="read-more">Read more <span aria-hidden="true">→</span></Button>
	{:else if post.type === 'note' || post.type === 'reply'}
		<NoteCard {post} thumbs={compact} counts={beside} />
	{:else}
		<PostMedia photos={post.photo} videos={post.video} audio={post.audio} thumb={compact} />
		{#if !compact}<BookmarkVideo {post} />{/if}
		<PostContent content={post.content} format={post.contentFormat} stated={post.properties?.['ai-attribution']} sizes={post.imageSizes} />
	{/if}
</article>

<style>
	.post {
		position: relative;
	}

	/* Anchors sit above the card by the pinned navigation's height, so a jump to one stops just below the nav.
	   (scroll-margin would be cleaner, but SvelteKit's client router undoes it after navigating.) */
	.anchor {
		position: absolute;
		top: calc(-1 * (var(--nav-lane) + var(--space-3)));
	}

	/* An article's main image is a thumbnail to the left of its title and text. */
	.has-thumb {
		display: grid;
		grid-template-columns: 6rem minmax(0, 1fr);
		column-gap: var(--space-4);
		align-items: start;
	}

	.has-thumb > :global(*) {
		grid-column: 2;
	}

	/* The metadata bar runs the card's whole width; the thumbnail sits under it, beside the title and text. */
	.has-thumb > :global(.post-meta) {
		grid-column: 1 / -1;
		grid-row: 1;
	}

	.has-thumb > .thumb {
		display: block;
		grid-column: 1;
		grid-row: 2 / span 12;
	}

	/* A wide main image runs across the card instead, under the metadata bar and above the title. */
	.has-banner > .thumb {
		display: block;
		margin: var(--space-2) 0 var(--space-3);
	}

	/* The page's lead article has room for a larger picture beside its large title. */
	.featured.has-thumb {
		grid-template-columns: 10rem minmax(0, 1fr);
		column-gap: var(--space-5);
	}

	.has-thumb :global(.read-more) {
		justify-self: start;
	}

	/* On a phone the text keeps the card's whole width: the thumbnail sits at the right, beside the title only. */
	@media (max-width: 600px) {
		.has-thumb,
		.featured.has-thumb {
			grid-template-columns: minmax(0, 1fr) 4.5rem;
			column-gap: var(--space-3);
		}

		.has-thumb > :global(*) {
			grid-column: 1 / -1;
		}

		.has-thumb > :global(.post-title) {
			grid-column: 1;
			grid-row: 2;
		}

		.has-thumb > .thumb {
			grid-column: 2;
			grid-row: 2;
		}
	}

	/* Compact: an article's summary is three lines. */
	.compact .preview {
		display: -webkit-box;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 3;
		line-clamp: 3;
	}

	.activity-sources {
		margin: var(--space-3) 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
		line-height: var(--lh-normal);
	}

	.activity-sources summary {
		width: fit-content;
		cursor: pointer;
	}

	.activity-sources summary:hover {
		color: var(--text-primary);
	}

	.activity-sources ul {
		margin: var(--space-2) 0 0;
		padding-left: 1.2em;
	}

	.activity-sources a {
		color: inherit;
		text-underline-offset: var(--underline-offset);
	}

	.activity-sources time {
		font-variant-numeric: tabular-nums;
	}

	.p-summary {
		margin: 0 0 var(--space-3);
		text-wrap: pretty;
	}

	.preview {
		margin: 0 0 var(--space-2);
		color: var(--text-secondary);
		font-size: 0.9375rem;
		line-height: var(--lh-normal);
	}

	.featured :global(.post-title .heading) {
		font-size: clamp(var(--fs-2xl), 4vw, 3.25rem);
		font-weight: var(--fw-semibold);
		line-height: 1.08;
	}

	.featured .preview {
		max-width: var(--measure);
		margin: var(--space-3) 0 var(--space-4);
		font-size: var(--fs-md);
		font-weight: var(--fw-light);
		line-height: var(--lh-relaxed);
	}
</style>
