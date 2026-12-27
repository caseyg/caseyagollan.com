<script lang="ts">
	import { Chip } from '$lib/components/ui';
	import WebmentionCounts from '$lib/components/WebmentionCounts.svelte';
	import { firstPerNetwork, socialSource } from '$lib/social-card';
	import type { MentionCounts } from '$lib/webmentions';

	interface Props {
		/** The post's own address, which its counts are kept under. */
		url: string;
		/** Its copies elsewhere (🦋, 🐘). */
		syndication?: string[];
		/** Counts already known, such as in Storybook; otherwise they're loaded. */
		counts?: MentionCounts;
		/** Counts from when the site was built, shown until today's are loaded. */
		start?: MentionCounts;
	}

	let { url, syndication = [], counts, start }: Props = $props();
</script>

<!-- A post's links out to its copies elsewhere, then its likes, reposts and replies: chips for a meta line or a card's footer. -->
{#each firstPerNetwork(syndication.map((link) => socialSource(link))) as source (source.url)}
	{#if source.hidden}<a class="u-syndication" href={source.url} hidden aria-hidden="true" tabindex="-1">{source.title}</a>
	{:else}<Chip href={source.url} size="sm" class="u-syndication" title={source.title} aria-label={source.title} target="_blank" rel="noopener">{source.label}</Chip>{/if}
{/each}
<WebmentionCounts {url} {counts} {start} />
