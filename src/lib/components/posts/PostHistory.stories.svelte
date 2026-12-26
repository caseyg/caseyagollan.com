<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import PostHistory from './PostHistory.svelte';
	import PostMeta from './PostMeta.svelte';
	import PostTitle from './PostTitle.svelte';
	import PostContent from './PostContent.svelte';
	import { article, articleVersions, note } from '$lib/storybook/fixtures';

	const { Story } = defineMeta({ title: 'Posts/PostHistory', tags: ['!autodocs'] });
</script>

{#snippet page(post: typeof article)}
	<div style="max-width: 40rem; min-height: 40rem">
		<PostHistory {post} versions={articleVersions}>
			{#snippet children(shown, history)}
				<PostMeta type={post.type} date={post.date} permalink="/2026/11/20/making-space/" {history} />
				<PostTitle post={shown} context="page" />
				<PostContent content={shown.content} format={shown.contentFormat} />
			{/snippet}
		</PostHistory>
	</div>
{/snippet}

<!-- An article: the clock in its meta line opens the bar, which stays at the bottom of the window while the article is in view. -->
<Story name="Article" asChild>{@render page(article)}</Story>

<!-- An article whose history is kept to itself: no clock. -->
<Story name="Article with history hidden" asChild>{@render page({ ...article, properties: { 'version-history': ['false'] } })}</Story>

<!-- A note shows its history only when told to. -->
<Story name="Note told to show it" asChild>{@render page({ ...note, properties: { 'version-history': ['true'] } })}</Story>
