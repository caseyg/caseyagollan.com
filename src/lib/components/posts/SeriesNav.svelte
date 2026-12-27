<script lang="ts">
	import Icon from '../ui/Icon.svelte';
	import type { SeriesPlace } from '$lib/tag-outline';
	import { tagKey } from '$lib/tag-tree';

	interface Props {
		/** Each series the post is part of. */
		series: SeriesPlace[];
		/** The series it is being read in, as in its address; none at its own address. */
		context?: string;
		/** The post's own address, for leaving the series. */
		permalink?: string;
		/** `end`: its own zone after the post, with the posts on either side; `mini`: one line above the post. */
		size?: 'end' | 'mini';
	}

	let { series, context, permalink, size = 'end' }: Props = $props();
	const chosen = $derived(context === undefined ? undefined : series.find((one) => tagKey(one.tag) === context));
	const full = $derived(chosen ? [chosen] : series);
	const others = $derived(chosen ? series.filter((one) => one !== chosen) : []);
</script>

<!--
	A post's place in a series (a tag's outline): which series, where in it, and the published posts
	on either side. At the end it is a zone of its own; at the top, one quiet line. Read inside a series
	it is that one alone, its name going to the series' page, with the others to switch to; at the post's
	own address it is all of them, each name opening the post inside that series. An only series has no
	address inside it, so its name goes to its page.
-->
{#snippet name(one: SeriesPlace)}
	{#if one === chosen || series.length === 1}<a href={one.href}>#{one.tag}</a>{:else}<a href={one.here} data-sveltekit-noscroll>#{one.tag}</a>{/if}
	<span class="place">{one.place} of {one.count}</span>
{/snippet}
{#snippet leave()}
	{#if chosen && permalink}<a class="leave" href={permalink} title="Leave series" data-sveltekit-noscroll><Icon name="close" size={13} /><span class="visually-hidden">Leave series #{chosen.tag}</span></a>{/if}
{/snippet}
{#snippet also()}
	{#if others.length}<p class="also">Also in {#each others as one (one.href)}<span class="other">{@render name(one)}</span>{/each}</p>{/if}
{/snippet}

{#snippet zones()}{#each full as one (one.href)}
	{#if size === 'mini'}
		<nav class="series-mini" aria-label="Series #{one.tag}">
			{@render name(one)}
			{#if one.previous}<a class="hop" rel="prev" href={one.previous.href} title={one.previous.title}><span aria-hidden="true">←</span><span class="visually-hidden">Previous: {one.previous.title}</span></a>{/if}
			{#if one.next}<a class="hop" rel="next" href={one.next.href} title={one.next.title}><span aria-hidden="true">→</span><span class="visually-hidden">Next: {one.next.title}</span></a>{/if}
			{@render leave()}
			{@render also()}
		</nav>
	{:else}
		<nav class="series-nav" aria-label="Series #{one.tag}">
			<div class="where">{@render name(one)}{@render leave()}</div>
			{#if one.previous || one.next}
				<div class="steps">
					{#if one.previous}<a class="step previous" rel="prev" href={one.previous.href}><span class="label"><span aria-hidden="true">←</span> Previous</span><span class="title">{one.previous.title}</span></a>{/if}
					{#if one.next}<a class="step next" rel="next" href={one.next.href}><span class="label">Next <span aria-hidden="true">→</span></span><span class="title">{one.next.title}</span></a>{/if}
				</div>
			{/if}
			{@render also()}
		</nav>
	{/if}
{/each}{/snippet}

<!-- The top lines share a row, so choosing a series doesn't move the post under them. -->
{#if size === 'mini'}<div class="minis">{@render zones()}</div>{:else}{@render zones()}{/if}

<style>
	.minis {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-5);
		margin-block-end: var(--space-3);
	}

	.series-mini {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-2);
		font-size: var(--fs-sm);
		color: var(--text-secondary);
	}

	.series-mini a {
		color: inherit;
	}

	.hop {
		text-decoration: none;
		color: var(--text-muted);
	}

	.hop:hover {
		color: var(--text-primary);
	}

	.series-nav {
		display: grid;
		gap: var(--space-3);
		margin-block: var(--space-7) var(--space-5);
		padding: var(--space-4);
		border-radius: var(--radius-lg);
		background: var(--surface-sunken);
	}

	.series-nav + .series-nav {
		margin-block-start: calc(-1 * var(--space-3));
	}

	.where {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.where a,
	.also a {
		color: inherit;
	}

	.series-mini .leave,
	.where .leave {
		display: inline-grid;
		place-items: center;
		min-width: 24px;
		min-height: 24px;
		color: var(--text-muted);
	}

	.series-mini .leave {
		align-self: center;
		margin-block: -4px;
	}

	.leave:hover {
		color: var(--text-primary);
	}

	.also {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1) var(--space-3);
		margin: 0;
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}

	.series-mini .also {
		margin-inline-start: var(--space-3);
	}

	.other {
		display: inline-flex;
		gap: var(--space-2);
	}

	.place {
		color: var(--text-muted);
		font-variant-numeric: tabular-nums;
	}

	.steps {
		display: grid;
		grid-template-columns: 1fr 1fr;
		gap: var(--space-4);
	}

	.step {
		display: grid;
		gap: var(--space-1);
		align-content: start;
		color: var(--text-primary);
		text-decoration: none;
	}

	.label {
		color: var(--text-muted);
		font-size: var(--fs-sm);
	}

	.step:hover .title {
		text-decoration: underline;
		text-underline-offset: 0.2em;
	}

	.next {
		grid-column: 2;
		text-align: end;
	}

	@media (max-width: 600px) {
		.steps {
			grid-template-columns: 1fr;
		}

		.next {
			grid-column: 1;
		}
	}
</style>
