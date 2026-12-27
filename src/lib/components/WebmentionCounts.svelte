<script lang="ts">
	import { liveCounts, mentionCounts } from '$lib/webmentions-client';
	import { targetPath, type MentionCounts } from '$lib/webmentions';
	import Chip from '$lib/components/ui/Chip.svelte';

	interface Props {
		url: string;
		/** Counts already known, such as in Storybook; otherwise they're loaded. */
		counts?: MentionCounts;
		/** Counts from when the site was built (a post's `mentionCounts`), shown until today's are loaded. */
		start?: MentionCounts;
	}

	let { url, counts: given, start }: Props = $props();

	// Kept with the address they were asked for, since a page can move on to another post and keep this chip.
	let asked = $state<{ url: string; counts: MentionCounts | null }>();
	const counts = $derived(given ?? (asked?.url === url ? asked.counts : undefined) ?? start);
	const likes = $derived(counts?.like ?? 0);
	const reposts = $derived(counts?.repost ?? 0);
	const replies = $derived(counts?.reply ?? 0);

	// Feeds share one request for every post's counts, read from the site's own copy.
	$effect(() => {
		if (given) return;
		const wanted = url;
		const path = targetPath(wanted) ?? wanted;
		void mentionCounts()
			.then((all) => (all ? (all[path] ?? { like: 0, repost: 0, reply: 0 }) : liveCounts(path)))
			// Nothing heard (null) is not nothing there: what the page was built with stays.
			.then((found) => { if (wanted === url) asked = { url: wanted, counts: found }; });
	});
</script>

{#if likes > 0 || reposts > 0 || replies > 0}
	<Chip href="{url}#webmentions" class="webmention-counts" title="{likes} favorite{likes !== 1 ? 's' : ''}, {reposts} repost{reposts !== 1 ? 's' : ''}, {replies} repl{replies === 1 ? 'y' : 'ies'}">
		{#if likes > 0}<span class="wm-count"><span aria-hidden="true">⭐</span>{likes}</span>{/if}
		{#if reposts > 0}<span class="wm-count"><span aria-hidden="true">🔁</span>{reposts}</span>{/if}
		{#if replies > 0}<span class="wm-count"><span aria-hidden="true">💬</span>{replies}</span>{/if}
	</Chip>
{/if}

<style>
	.wm-count {
		display: inline-flex;
		gap: 0.2em;
		font-variant-numeric: tabular-nums;
	}

	.wm-count + .wm-count {
		margin-left: 0.25em;
	}
</style>
