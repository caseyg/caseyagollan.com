<script lang="ts">
	import type { SeriesProgress } from '$lib/tag-outline';

	export interface OutlineTag {
		name: string;
		/** Lower-case tag. */
		key?: string;
		/** Its page; none for a tag only drafts carry. */
		href?: string;
		/** Posts under it, those of the tags under it included. */
		count: number;
		/** Drafts under it, shown when it has no posts. */
		drafts?: number;
		depth: number;
		/** The start of its description, as plain text. */
		summary?: string;
		/** Its series' progress, counted in its place, when its page has one. */
		series?: SeriesProgress;
	}

	interface Props {
		/** Organized tags in reading order, each tag's children after it one level deeper. */
		tags: OutlineTag[];
	}

	let { tags }: Props = $props();

	type Branch = OutlineTag & { children: Branch[] };
	const branches = $derived.by(() => {
		const root: Branch[] = [];
		const stack: Branch[] = [];
		for (const tag of tags) {
			const branch: Branch = { ...tag, children: [] };
			while (stack.length && stack[stack.length - 1].depth >= tag.depth) stack.pop();
			(stack.length ? stack[stack.length - 1].children : root).push(branch);
			stack.push(branch);
		}
		return root;
	});
</script>

{#snippet list(items: Branch[], top: boolean)}
	<ul class={top ? 'tag-outline' : 'tag-branch'} aria-label={top ? 'Tags' : undefined}>
		{#each items as tag (tag.key ?? tag.href ?? tag.name)}
			<li>
				{#if tag.href}<a href={tag.href} class="name" class:top>{tag.name}</a>{:else}<span class="name" class:top>{tag.name}</span>{/if}
				{#if tag.series}
					<span class="count">{tag.series.published} of {tag.series.total}<span class="visually-hidden"> published</span></span>
				{:else if tag.count}
					<span class="count">{tag.count}<span class="visually-hidden"> {tag.count === 1 ? 'post' : 'posts'}</span></span>
				{:else if tag.drafts}
					<span class="count">{tag.drafts} {tag.drafts === 1 ? 'draft' : 'drafts'}</span>
				{/if}
				{#if tag.summary}<p class="summary">{tag.summary}</p>{/if}
				{#if tag.children.length}{@render list(tag.children, false)}{/if}
			</li>
		{/each}
	</ul>
{/snippet}

{#if branches.length}{@render list(branches, true)}{/if}

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tag-outline {
		display: grid;
		gap: var(--space-5);
		margin-block-end: var(--space-7);
	}

	.tag-branch {
		display: grid;
		gap: var(--space-2);
		margin-block-start: var(--space-2);
		padding-inline-start: var(--space-4);
		border-inline-start: 1px solid var(--border);
	}

	a {
		color: var(--text-primary);
		text-decoration: none;
	}

	a.top {
		font-size: var(--fs-xl);
		font-weight: var(--fw-medium);
	}

	a:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.count {
		margin-inline-start: var(--space-2);
		color: var(--text-muted);
		font-size: var(--fs-sm);
		font-variant-numeric: tabular-nums;
	}

	.summary {
		margin: var(--space-1) 0 0;
		max-width: var(--measure);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.visually-hidden {
		position: absolute;
		width: 1px;
		height: 1px;
		overflow: hidden;
		clip-path: inset(50%);
		white-space: nowrap;
	}
</style>
