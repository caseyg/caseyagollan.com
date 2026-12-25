<script lang="ts">
	import { Chip, Prose } from '$lib/components/ui';

	interface Props {
		/** The tag's description as HTML, rendered from its Markdown on the server. */
		description?: string;
		/** Tags organized under this one that have a page. */
		/** The tags under this one, each with how many posts its page holds (its own tags' included). */
		children?: { name: string; href: string; count?: number }[];
	}

	let { description = '', children = [] }: Props = $props();
</script>

{#if description || children.length}
	<div class="tag-intro">
		{#if description}
			<Prose class="tag-description">{@html description}</Prose>
		{/if}
		{#if children.length}
			<ul class="tag-children" aria-label="Tags under this one">
				{#each children as child (child.href)}
					<li><Chip href={child.href} variant="soft" size="sm">#{child.name}{#if child.count}<span class="count">{child.count}<span class="visually-hidden"> {child.count === 1 ? 'post' : 'posts'}</span></span>{/if}</Chip></li>
				{/each}
			</ul>
		{/if}
	</div>
{/if}

<style>
	.tag-intro {
		display: grid;
		gap: var(--space-3);
		max-width: var(--measure);
		margin-block-end: var(--space-6);
	}

	.count {
		margin-inline-start: var(--space-1);
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.tag-children {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin: 0;
		padding: 0;
		list-style: none;
	}
</style>
