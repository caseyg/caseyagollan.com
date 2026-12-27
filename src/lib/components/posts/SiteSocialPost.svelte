<script lang="ts">
 import SocialPost from './SocialPost.svelte';
 import PostContent from './PostContent.svelte';
 import PostMedia from './PostMedia.svelte';
 import WebmentionCounts from '$lib/components/WebmentionCounts.svelte';
 import type { MentionCounts } from '$lib/webmentions';
 import { getPostPermalink, type Post } from '$lib/posts-types';
 import { siteAuthor, socialSource } from '$lib/social-card';
 import { renderLinkPreviews, renderPostQuotations } from '$lib/utils/post-details';
 import { localizeLinks } from '$lib/wiki/links';
 import AiLabel from './AiLabel.svelte';
 import { postAiStatement } from '$lib/post-ai';
 import './social-card.css';
 /** One of the site's own notes or replies, drawn as a SocialPost with its syndicated copies as source links. */
 let { post, connected = false, hEntry = false, editHref, replyTo, byline = true, counts = false, countsIn = 'links', thumbs = false, label = false }: { /** Shows the post's AI label in a footer under a line, where no PostMeta above the card does. */ label?: boolean; /** Where the counts go: beside the links out in the meta line, or in a footer under a line. */ countsIn?: 'links' | 'footer'; post: Post; /** Pictures as thumbnails (see PostMedia). */ thumbs?: boolean; /** Shows the post's likes, reposts and replies beside its links, where no PostMeta above the card does. Given numbers are shown as they are; `true` loads them. */ counts?: boolean | MentionCounts; /** Off, only the post's content (see SocialPost). */ byline?: boolean; connected?: boolean; hEntry?: boolean; editHref?: string; /** Who this replies to, when that post is not shown above it. */ replyTo?: { url: string; label: string } } = $props();
 // On this site the handle is the domain.
 const author = { ...siteAuthor, handle: '@caseyagollan.com' };
 const sources = $derived((post.syndication ?? []).map(link => socialSource(link, 'u-syndication')));
 const cards = $derived(renderLinkPreviews(post));
 const quotes = $derived(renderPostQuotations(post));
 const permalink = $derived(getPostPermalink(post));
 const ai = $derived(label ? postAiStatement(post) : undefined);
 const inFoot = $derived(counts && countsIn === 'footer');
</script>

<SocialPost {author} date={post.date} url={permalink} {sources} {editHref} {connected} {hEntry} {byline} context={replyTo ? replyContext : undefined} actions={counts && countsIn === 'links' ? responseCounts : undefined} footer={inFoot || ai ? foot : undefined}>
 {#if hEntry && post.inReplyTo && !replyTo}<a class="u-in-reply-to" href={post.inReplyTo} hidden>In reply to</a>{/if}
 <div class="social-card-scope">
  {#if post.summary}<p class="p-summary">{post.summary}</p>{/if}
  <PostMedia photos={post.photo} videos={post.video} audio={post.audio} thumb={thumbs} />
  <PostContent content={post.content} format={post.contentFormat} stated={post.properties?.['ai-attribution']} sizes={post.imageSizes} />
  {#if cards}{@html localizeLinks(cards)}{/if}
  {#if quotes}<div class="social-quoted-post">{@html localizeLinks(quotes)}</div>{/if}
 </div>
</SocialPost>

{#snippet replyContext()}Replying to <a class:u-in-reply-to={hEntry} href={replyTo?.url}>{replyTo?.label}</a>{/snippet}
{#snippet foot()}{#if inFoot}{@render responseCounts()}{/if}{#if ai}<span class="ai"><AiLabel statement={ai} look="beside" link /></span>{/if}{/snippet}
{#snippet responseCounts()}<WebmentionCounts url={permalink} counts={counts === true ? undefined : counts || undefined} start={post.mentionCounts} />{/snippet}
