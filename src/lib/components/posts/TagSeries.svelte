<script lang="ts">
	import { sameRef, seriesHref, type OutlineLine } from '$lib/tag-outline';
	import { onMount } from 'svelte';
	import Icon from '../ui/Icon.svelte';
	import Chip from '../ui/Chip.svelte';
	import { hasDrafts, seriesHill, seriesLineNote, type HillPlaces } from '$lib/series-hill';
	import { formatAbsoluteDate } from '$lib/utils/formatDate';

	interface Props {
		/** The tag's outline in reading order, each line's children after it one level deeper. */
		lines: OutlineLine[];
		/** Names the list for assistive technology. */
		label?: string;
		/** The page being read, marked where it sits in the outline. */
		current?: string;
		/** The series' tag: its posts are linked inside it, and its drafts' places are read from the hill chart. */
		tag?: string;
		/** The drafts' places, given instead of read, as in stories. */
		places?: HillPlaces;
		/** Beside something being written: drafts link to their editors, and every line opens in a new tab. */
		writing?: boolean;
	}

	let { lines, label = 'Outline', current, tag, places: given, writing = false }: Props = $props();
	let read = $state<HillPlaces>();
	const places = $derived(given ?? read);
	// Dates are relative to when the page is read. The page is built with them too, as of then, so no line grows when it wakes up.
	let now = $state(new Date());
	onMount(() => {
		now = new Date();
	});
	$effect(() => {
		if (!given && tag && hasDrafts(lines)) void seriesHill(tag).then((found) => (read = found.places));
	});
	const here = (line: OutlineLine) => !!current && (sameRef(line.ref) === sameRef(current) || (!!line.href && sameRef(line.href) === sameRef(current)));

	type Branch = OutlineLine & { children: Branch[] };
	const branches = $derived.by(() => {
		const root: Branch[] = [];
		const stack: Branch[] = [];
		for (const line of lines) {
			const branch: Branch = { ...line, children: [] };
			while (stack.length && stack[stack.length - 1].depth >= line.depth) stack.pop();
			(stack.length ? stack[stack.length - 1].children : root).push(branch);
			stack.push(branch);
		}
		return root;
	});
</script>

<!--
	A tag's outline, a series as it fills in: published posts and tags link, drafts show their
	working titles in a quieter ink until they are published.
-->
{#snippet list(items: Branch[], top: boolean)}
	<ol class={top ? 'tag-series' : 'tag-series-branch'} aria-label={top ? label : undefined}>
		{#each items as line (line.ref)}
			<li class:draft={line.draft} class:related={line.related}>
				{#if line.related}<span class="related-mark" title="Related"><Icon name="link" size={13} /><span class="visually-hidden">Related: </span></span>{/if}
				<span class="line">{#if here(line)}<span class="current" aria-current="page">{line.title}</span>{:else if line.href && (writing || !line.draft)}<a href={seriesHref(line, tag)} target={writing ? '_blank' : undefined}>{line.title}{#if line.draft}<span class="visually-hidden"> (draft)</span>{/if}</a>{:else}<span>{line.title}<span class="visually-hidden"> (draft)</span></span>{/if}
				{#if line.draft && !line.related}<Chip variant="soft" class="wip">{seriesLineNote(line, places, now)}</Chip>{:else if line.published && !line.related}<time class="when" datetime={line.published} title={formatAbsoluteDate(line.published)}>{seriesLineNote(line, places, now)}</time>{/if}</span>
				{#if line.children.length}{@render list(line.children, false)}{/if}
			</li>
		{/each}
	</ol>
{/snippet}

{#if branches.length}{@render list(branches, true)}{/if}

<style>
	ol {
		margin: 0;
		padding: 0;
		list-style: none;
		display: grid;
		gap: var(--space-1);
	}

	.tag-series {
		max-width: var(--measure);
		counter-reset: series;
	}

	.tag-series-branch {
		margin-block-start: var(--space-1);
		padding-inline-start: var(--space-4);
		border-inline-start: 1px solid var(--border);
	}

	.tag-series > li:not(.related) {
		counter-increment: series;
	}

	.tag-series > li {
		display: grid;
		grid-template-columns: 2ch 1fr;
		column-gap: var(--space-2);
	}

	.tag-series > li::before {
		content: counter(series);
	}

	/* A related line isn't part of the series: a link mark where its number would be. */
	.tag-series > li.related::before {
		content: none;
	}

	.tag-series > li::before {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
		text-align: end;
	}

	.tag-series > li > :global(ol) {
		grid-column: 2;
	}

	li {
		line-height: var(--lh-snug);
	}

	a {
		color: var(--text-primary);
		text-decoration-color: var(--border);
		text-underline-offset: 0.2em;
	}

	a:hover {
		text-decoration-color: currentColor;
	}

	.draft > .line > a,
	.draft > .line > span:not(.current) {
		color: var(--text-muted);
	}

	.related-mark {
		display: inline-flex;
		align-items: center;
		color: var(--text-muted);
	}

	.tag-series > li.related > .related-mark {
		justify-content: end;
	}

	.tag-series-branch .related-mark {
		margin-inline-end: var(--space-1);
		vertical-align: -0.1em;
	}

	.current {
		font-weight: var(--fw-semibold);
	}

	.when {
		color: var(--text-muted);
		font-size: var(--fs-xs);
		white-space: nowrap;
	}

	li :global(.wip) {
		padding-block: 0;
		vertical-align: 0.1em;
		white-space: nowrap;
	}
</style>
