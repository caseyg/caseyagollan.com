<script lang="ts">
	import type { Snippet } from 'svelte';
	import { Chip, Heading, Prose } from '$lib/components/ui';
	import { progressWords, type OutlineLine, type SeriesProgress as Progress } from '$lib/tag-outline';
	import SeriesProgress from './SeriesProgress.svelte';
	import SeriesDots from './SeriesDots.svelte';

	export interface TagChild {
		name: string;
		/** Its page; none for a tag only drafts carry. */
		href?: string;
		/** Posts its page holds, its own tags' included. */
		count?: number;
		/** Drafts carrying it, shown when it has no posts. */
		drafts?: number;
		/** Its series' progress, when its page has one: such tags stand apart, first. */
		series?: Progress;
	}

	interface Props {
		/** The tag, as the page's title. */
		name: string;
		/** The tag's description as HTML, rendered from its Markdown on the server. */
		description?: string;
		/** The tags organized under this one. */
		children?: TagChild[];
		/** The progress of the series this tag's page holds. */
		series?: Progress;
		/** The series' outline, for its dots to go to each piece. */
		lines?: OutlineLine[];
		/** The owner's controls, after the tags under it. */
		actions?: Snippet;
		/** Holds the controls' room, unseen, until the owner's session is confirmed (`owner-room` in app.css). */
		actionsPending?: boolean;
	}

	let { name, description = '', children = [], series, lines = [], actions, actionsPending = false }: Props = $props();
	const serial = $derived(children.filter((child) => child.series));
	const plain = $derived(children.filter((child) => !child.series));
</script>

<!-- A tag page's visible header: its name, what it is about, and the tags under it. -->
<div class="tag-intro">
	{#if series}<div class="series-line">Series {#if lines.length}<SeriesDots {lines} tag={name} /> <span class="series-count">{progressWords(series)}</span>{:else}<SeriesProgress progress={series} />{/if}</div>{/if}
	<Heading level={1} size="display">#{name}</Heading>
	{#if description}
		<Prose class="tag-description">{@html description}</Prose>
	{/if}
	{#snippet chips(list: TagChild[], label: string)}
		<ul class="tag-children" aria-label={label}>
			{#each list as child (child.name)}
				<li>
					<Chip href={child.href} variant="soft" size="sm">
						#{child.name}
						{#if child.series}
							<span class="count"><SeriesProgress progress={child.series} compact /></span>
						{:else if child.count}
							<span class="count">{child.count}<span class="visually-hidden"> {child.count === 1 ? 'post' : 'posts'}</span></span>
						{:else if child.drafts}
							<span class="count">{child.drafts} {child.drafts === 1 ? 'draft' : 'drafts'}</span>
						{/if}
					</Chip>
				</li>
			{/each}
		</ul>
	{/snippet}
	{#if serial.length}{@render chips(serial, `Series under #${name}`)}{/if}
	{#if plain.length}{@render chips(plain, `Tags under #${name}`)}{/if}
	{#if actions}<div class="tag-actions" class:owner-room={actionsPending}>{@render actions()}</div>{/if}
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

	.series-count {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.series-line {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		margin: 0;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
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
