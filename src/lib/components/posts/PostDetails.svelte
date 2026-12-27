<script lang="ts">
 import SocialCard from './SocialCard.svelte';
 import SavedSocialPost from './SavedSocialPost.svelte';
 import PostFacts from './facts/PostFacts.svelte';
 import type { Post } from '$lib/posts-types';
 import { postDetailSnapshots, renderPostDetails } from '$lib/utils/post-details';
 import { localizeLinks } from '$lib/wiki/links';
 // The meta line already says what was liked, reposted or replied to, so only the saved post is shown here.
 // Notes and replies draw their context inside their own card, so they get only the remaining details.
 // Structured details (an event's time and place, an RSVP, a checkin, a book) are drawn by PostFacts.
 /** `brief` on a card in a feed, where a long collection is cut short. */
 let { post, brief = false }: { post: Post; brief?: boolean } = $props();
 const own = $derived(post.type === 'note' || post.type === 'reply');
 const snapshots = $derived(own ? [] : postDetailSnapshots(post));
 const details = $derived(renderPostDetails(post,{omitQuotations:own,omitReply:own || post.type === 'rsvp' || post.type === 'issue',omitLinkPreviews:own,omitReactionLabel:true,omitSnapshots:true,omitFacts:true}));
</script>

{#each snapshots as snapshot (snapshot.url)}
 <SocialCard><SavedSocialPost {snapshot} /></SocialCard>
{/each}
<PostFacts {post} {brief} />
{#if details}
 <div class="post-details social-card-scope">{@html localizeLinks(details)}</div>
{/if}

<style>
 .post-details { line-height: 1.6; overflow-wrap: anywhere; }
 .post-details :global(p) { margin: var(--space-2) 0; }
 .post-details :global(a) { color: inherit; text-decoration-thickness: from-font; text-underline-offset: var(--underline-offset); }
 .post-details :global(section) { margin: var(--space-3) 0; padding-left: var(--space-4); border-left: 2px solid var(--border-strong); }
 .post-details :global(iframe) { max-width: 100%; border: 0; }
 .post-details :global(blockquote) { margin: var(--space-3) 0; padding-left: var(--space-4); border-left: 2px solid var(--border-strong); color: var(--text-secondary); }
 .post-details :global(blockquote p) { margin: 0 0 var(--space-1); font-size: var(--fs-lg); line-height: var(--lh-normal); color: var(--text-primary); }
 .post-details :global(blockquote footer) { font-size: var(--fs-sm); }
 .post-details :global(cite) { font-style: normal; }
 .post-details :global(cite .p-name) { font-style: italic; }
 .post-details :global(ul) { margin: var(--space-2) 0; padding-left: var(--space-5); }
 .post-details :global(h3) { margin: var(--space-4) 0 var(--space-1); font-size: var(--fs-md); font-weight: var(--fw-semibold); }
</style>
