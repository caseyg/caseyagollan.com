<script lang="ts">
	import type { SeriesProgress as Progress } from '$lib/tag-outline';
	import { tagRuns } from '$lib/tag-runs';
	import SeriesProgress from './SeriesProgress.svelte';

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
		/** Its series' progress, drawn as dots after its count, when its page has one. */
		series?: Progress;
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

{#snippet entry(tag: Branch, top: boolean)}
	{#if tag.href}<a href={tag.href} class="name" class:top>{tag.name}</a>{:else}<span class="name" class:top>{tag.name}</span>{/if}
{/snippet}

{#snippet list(items: Branch[], top: boolean)}
	<ul class={top ? 'tag-outline' : 'tag-branch'} aria-label={top ? 'Tags' : undefined}>
		{#each tagRuns(items) as run (run[0].key ?? run[0].href ?? run[0].name)}
			{#if run.length > 1 && !top}
				{#each run as tag, index (tag.key ?? tag.href ?? tag.name)}
					<li class="small" class:unused={!tag.count} class:joined={index < run.length - 1}>{@render entry(tag, false)}{#if tag.count}<span class="visually-hidden"> {tag.count} post</span>{/if}</li>
				{/each}
			{:else}
				{#each run as tag (tag.key ?? tag.href ?? tag.name)}
					<li class="own" class:unused={!tag.count && !tag.drafts && !tag.series && !tag.children.length}>
						{@render entry(tag, top)}
						{#if tag.count}
							<span class="count">{tag.count}<span class="visually-hidden"> {tag.count === 1 ? 'post' : 'posts'}</span></span>
						{:else if tag.drafts && !tag.series}
							<span class="count">{tag.drafts} {tag.drafts === 1 ? 'draft' : 'drafts'}</span>
						{/if}
						{#if tag.series}<span class="dots"><SeriesProgress progress={tag.series} compact /></span>{/if}
						{#if tag.summary}<p class="summary" title={tag.summary}>{tag.summary}</p>{/if}
						{#if tag.children.length}{@render list(tag.children, false)}{/if}
					</li>
				{/each}
			{/if}
		{/each}
	</ul>
{/snippet}

<!--
	The organized tags as a map: each top tag with everything under it stays whole in a column, as
	many columns as fit. Small tags side by side share a line, so the page stays short.
-->
{#if branches.length}{@render list(branches, true)}{/if}

<style>
	ul {
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.tag-outline {
		columns: 15rem 3;
		column-gap: var(--space-6);
		margin-block-end: var(--space-7);
	}

	.tag-outline > li {
		break-inside: avoid;
		padding-block-end: var(--space-6);
	}

	.tag-branch {
		margin-block-start: var(--space-2);
		padding-inline-start: var(--space-3);
		border-inline-start: 1px solid var(--border);
	}

	.tag-branch > .own + li,
	.tag-branch > .small + .own {
		margin-block-start: var(--space-2);
	}

	/* A run reads on as one line of text. */
	.small {
		display: inline;
		font-size: var(--fs-sm);
	}

	.small.joined::after {
		content: ' · ';
		content: ' · ' / '';
		color: var(--text-muted);
	}

	a {
		color: var(--text-primary);
		text-decoration: none;
	}

	.unused > .name {
		color: var(--text-muted);
	}

	.name.top {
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

	.dots {
		margin-inline-start: var(--space-2);
	}

	.summary {
		display: -webkit-box;
		margin: 0;
		overflow: hidden;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		color: var(--text-secondary);
		font-size: var(--fs-xs);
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
