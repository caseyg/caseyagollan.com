<script lang="ts">
	import TagSeries from './TagSeries.svelte';
	import DraftHillLive from './DraftHillLive.svelte';
	import type { TagPageEdit } from '$lib/tag-page-edit.svelte';
	import type { OutlineLine } from '$lib/tag-outline';

	interface Props {
		/** The tag whose outline this is. */
		tag: string;
		/** The outline as the site was built with it. */
		lines: OutlineLine[];
		/** The page's editor, in its header: the outline is arranged there, and what it saved shows here. */
		edit?: TagPageEdit;
		/** Stand-in drafts on the hill, for Storybook. */
		demo?: boolean;
	}

	let { tag, lines: built, edit, demo = false }: Props = $props();
	const lines = $derived(edit?.outline ?? built);
</script>

<!-- A tag's outline on its page: as built for visitors; for the owner, as last saved from the page's editor, and out of the way while that is open. -->
{#if lines.length && !edit?.editing}
	<section class="tag-series-live" aria-label="Outline">
		<TagSeries {lines} label="Outline of #{tag}" {tag} />
		{#if lines.some((line) => line.draft)}<DraftHillLive {tag} collapsible {demo} />{/if}
	</section>
{/if}

<style>
	.tag-series-live {
		display: grid;
		gap: var(--space-3);
		margin-block: var(--space-4) var(--space-6);
	}
</style>
