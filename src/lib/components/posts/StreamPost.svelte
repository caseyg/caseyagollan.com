<script lang="ts">
	import { untrack } from 'svelte';
	import { letGo } from '$lib/let-go';
	import type { Post } from '$lib/posts-types';
	import PostCard from './PostCard.svelte';
	import ThreadGroup from './ThreadGroup.svelte';

	interface Props {
		post: Post;
		showType?: boolean;
		activeTag?: string;
	}

	let { post, showType, activeTag }: Props = $props();
	// Another post is another card (the list keys them). This one never sees its post go, as its row empties or is put to another use.
	const shown = untrack(() => post);
</script>

<!-- One post of a `PostStream`: a conversation, or a card. -->
<div {@attach letGo}>
	{#if shown.indexThreadPosts}<ThreadGroup post={shown} {showType} {activeTag} />{:else}<PostCard post={shown} {showType} {activeTag} />{/if}
</div>

<style>
	div {
		display: contents;
	}
</style>
