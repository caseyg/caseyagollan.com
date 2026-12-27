<script lang="ts">
	import WebmentionCounts from '$lib/components/WebmentionCounts.svelte';
	import { socialSource } from '$lib/social-card';
	import SourceLinks from './SourceLinks.svelte';
	import type { MentionCounts } from '$lib/webmentions';

	interface Props {
		/** The post's own address, which its counts are kept under. */
		url: string;
		/** Its copies elsewhere (🦋, 🐘, Are.na). */
		syndication?: string[];
		/** Counts already known, such as in Storybook; otherwise they're loaded. */
		counts?: MentionCounts;
		/** Counts from when the site was built, shown until today's are loaded. */
		start?: MentionCounts;
	}

	let { url, syndication = [], counts, start }: Props = $props();
</script>

<!-- A post's links out to its copies elsewhere, then its likes, reposts and replies: chips for a meta line or a card's footer. -->
<SourceLinks sources={syndication.map((link) => socialSource(link, 'u-syndication'))} />
<WebmentionCounts {url} {counts} {start} />
