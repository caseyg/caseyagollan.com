<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Chip, Heading, Prose } from '$lib/components/ui';

	export interface TagChild {
		name: string;
		/** Its page; none for a tag only drafts carry. */
		href?: string;
		/** Posts its page holds, its own tags' included. */
		count?: number;
		/** Drafts carrying it, shown when it has no posts. */
		drafts?: number;
	}

	interface Props {
		/** The tag, as the page's title. */
		name: string;
		/** The tag's description as HTML, rendered from its Markdown on the server. */
		description?: string;
		/** The tags organized under this one. */
		children?: TagChild[];
		/** The owner's controls, after the tags under it. */
		actions?: Snippet;
	}

	let { name, description = '', children = [], actions }: Props = $props();
</script>

<!-- A tag page's visible header: its name, what it is about, and the tags under it. -->
<div class="tag-intro">
	<Heading level={1} size="display">#{name}</Heading>
	{#if description}
		<Prose class="tag-description">{@html description}</Prose>
	{/if}
	{#if children.length}
		<ul class="tag-children" aria-label="Tags under #{name}">
			{#each children as child (child.name)}
				<li>
					<Chip href={child.href} variant="soft" size="sm">
						#{child.name}
						{#if child.count}
							<span class="count">{child.count}<span class="visually-hidden"> {child.count === 1 ? 'post' : 'posts'}</span></span>
						{:else if child.drafts}
							<span class="count">{child.drafts} {child.drafts === 1 ? 'draft' : 'drafts'}</span>
						{/if}
					</Chip>
				</li>
			{/each}
		</ul>
	{/if}
	{#if actions}<div class="tag-actions">{@render actions()}</div>{/if}
</div>

<style>
	.tag-intro {
		display: grid;
		gap: var(--space-3);
		max-width: var(--measure);
	}

	.tag-intro :global(.tag-description) {
		color: var(--text-secondary);
	}

	.tag-intro :global(.tag-description > :first-child) {
		margin-block-start: 0;
	}

	.tag-intro :global(.tag-description > :last-child) {
		margin-block-end: 0;
	}

	.count {
		margin-inline-start: var(--space-1);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.tag-actions {
		display: flex;
		gap: var(--space-2);
	}

	.tag-children {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: var(--space-1) 0 0;
		padding: 0;
		list-style: none;
	}
</style>
