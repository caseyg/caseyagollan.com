<script lang="ts">
	import Icon from '../ui/Icon.svelte';
	import { progressWords, seriesProgress, type WritingPlace } from '$lib/tag-outline';
	import { tagKey } from '$lib/tag-tree';
	import TagSeries from './TagSeries.svelte';
	import SeriesDots from './SeriesDots.svelte';

	interface Props {
		/** Each series the post is part of. */
		series: WritingPlace[];
		/** The post being read, marked in each outline: its own address, or a draft's outline ref. */
		current: string;
		/** The series it is being read in, as in its address; none at its own address. */
		context?: string;
		/** Beside a post being written: every series comes with its whole outline, drafts link to their editors, and links open in a new tab. */
		writing?: boolean;
	}

	let { series, current, context, writing = false }: Props = $props();
	const chosen = $derived(context === undefined ? undefined : series.find((one) => tagKey(one.tag) === context));
	// The series in hand comes with its outline; so does an only one, where there is nothing to choose between.
	const open = $derived(writing ? series : chosen ? [chosen] : series.length === 1 ? series : []);
	const rest = $derived(series.filter((one) => !open.includes(one)));
	const target = $derived(writing ? '_blank' : undefined);
</script>

<!--
	Beside a post in a series: the series it is being read in, its whole outline with the post marked in
	it, and the others it is part of as a line of dots each, a name going to the post inside that series.
-->
{#each open as one (one.href)}
	<nav class="series-sidebar" aria-label="Series #{one.tag}">
		{#if !writing}<p class="kind">Series</p>{/if}
		<div class="where">
			<a href={one.href} {target}>#{one.tag}</a>
			<SeriesDots lines={one.lines} tag={one.tag} {current} {writing} />
			<span class="place">{#if one.place}{one.place} of {one.count}{:else}{progressWords(seriesProgress(one.lines) ?? { published: 0, total: 0 })}{/if}</span>
			{#if chosen}<a class="leave" href={current} title="Leave series" data-sveltekit-noscroll><Icon name="close" size={13} /><span class="visually-hidden">Leave series #{one.tag}</span></a>{/if}
		</div>
		<TagSeries lines={one.lines} label="Outline of #{one.tag}" {current} tag={one.tag} {writing} />
	</nav>
{/each}
{#if rest.length}
	<nav class="series-sidebar" aria-label={open.length ? 'Other series' : 'Series'}>
		<p class="kind">{open.length ? 'Also in' : 'Series'}</p>
		{#each rest as one (one.href)}
			<div class="where"><a href={one.here} data-sveltekit-noscroll>#{one.tag}</a> <SeriesDots lines={one.lines} tag={one.tag} {current} /> <span class="place">{one.place} of {one.count}</span></div>
		{/each}
	</nav>
{/if}

<style>
	.series-sidebar {
		display: grid;
		gap: var(--space-3);
		font-size: var(--fs-sm);
	}

	.kind {
		margin: 0 0 calc(-1 * var(--space-2));
		color: var(--text-muted);
		font-size: var(--fs-xs);
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}

	.where {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-1) var(--space-2);
		margin: 0;
		color: var(--text-secondary);
	}

	.where a {
		color: inherit;
	}

	.where .leave {
		display: inline-grid;
		place-items: center;
		min-width: 24px;
		min-height: 24px;
		margin-inline-start: auto;
		color: var(--text-muted);
	}

	.where .leave:hover {
		color: var(--text-primary);
	}

	.place {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}
</style>
