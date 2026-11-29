<script lang="ts">
	import type { TablePostAs } from '$lib/table-post';
	import ActionMenu, { type ActionItem } from '../ui/ActionMenu.svelte';
	import Count from '../ui/Count.svelte';

	interface Props {
		/** Whether visitors can see the table. With `onpublish`, the menu has Publish or Unpublish. */
		published?: boolean;
		onpublish?: (published: boolean) => void;
		/** With `onpost`, the menu starts a draft post with the table in it, live or as a picture. */
		onpost?: (as: TablePostAs) => void;
		/** A post is being made. */
		posting?: boolean;
		/** With `ontags`, the menu opens the tag panel. `count` is how many things have tag changes not saved yet. */
		tags?: { open: boolean; count: number };
		ontags?: () => void;
		/** Something about saving worth saying: “Saving…”, “Couldn’t save”. Nothing while all is saved. */
		status?: string;
		align?: 'start' | 'end';
	}

	let { published = false, onpublish, onpost, posting = false, tags, ontags, status, align = 'start' }: Props = $props();

	const items = $derived<ActionItem[]>([
		...(onpublish ? [{ value: 'publish', label: published ? 'Unpublish' : 'Publish', icon: 'globe' as const }] : []),
		...(tags && ontags ? [{ value: 'tags', label: 'Tags', icon: 'hash' as const, detail: tags.count ? `${tags.count} not saved` : undefined }] : []),
		...(onpost
			? [
					{ value: 'post:embed', label: 'Embed the table', icon: 'frame' as const, group: 'New draft post', disabled: posting },
					{ value: 'post:picture', label: 'A picture of the table', icon: 'image' as const, group: 'New draft post', disabled: posting }
				]
			: [])
	]);

	function act(value: string) {
		if (value === 'publish') onpublish?.(!published);
		else if (value === 'tags') ontags?.();
		else if (value.startsWith('post:')) onpost?.(value.slice(5) as TablePostAs);
	}
</script>

<!--
	The table as a document, beside its name: whether it is a draft or published, and what is done
	with the whole of it (publish, tags, a post made from it). Saving is mentioned only while it is
	under way or has failed.
-->
<span class="table-document">
	{#if items.length}
		<ActionMenu label={published ? 'Published' : 'Draft'} {items} {align} onaction={act} class="table-document-trigger">
			{published ? 'Published' : 'Draft'}{#if tags?.count}<Count value={tags.count} label="{tags.count} tag changes not saved" />{/if}
		</ActionMenu>
	{/if}
	{#if status}<span class="status" role="status">{status}</span>{/if}
</span>

<style>
	.table-document {
		display: inline-flex;
		align-items: stretch;
		gap: var(--space-2);
		min-width: 0;
	}

	/* The trigger sits beside the trail, drawn as the trail is: the same height, hairline and ground. */
	:global(.table-document-trigger) {
		gap: var(--space-2);
		border-color: var(--border);
		background: var(--bg-primary);
	}

	.status {
		align-self: center;
		color: var(--text-muted);
		font-size: var(--fs-xs);
		white-space: nowrap;
	}

	/* On a phone the corner has room for the name and the menu, no more. */
	@media (max-width: 600px) {
		.status {
			display: none;
		}
	}
</style>
