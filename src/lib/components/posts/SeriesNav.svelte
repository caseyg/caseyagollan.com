<script lang="ts">
	import type { SeriesPlace } from '$lib/tag-outline';

	interface Props {
		/** Each series the post is part of. */
		series: SeriesPlace[];
		/** `end`: its own zone after the post, with the posts on either side; `mini`: one line above the post. */
		size?: 'end' | 'mini';
	}

	let { series, size = 'end' }: Props = $props();
</script>

<!--
	A post's place in a series (a tag's outline): which series, where in it, and the published posts
	on either side. At the end it is a zone of its own; at the top, one quiet line.
-->
{#each series as one (one.href)}
	{#if size === 'mini'}
		<nav class="series-mini" aria-label="#{one.tag}">
			<a href={one.href}>#{one.tag}</a>
			<span class="place">{one.place} of {one.count}</span>
			{#if one.previous}<a class="hop" rel="prev" href={one.previous.href} title={one.previous.title}><span aria-hidden="true">←</span><span class="visually-hidden">Previous: {one.previous.title}</span></a>{/if}
			{#if one.next}<a class="hop" rel="next" href={one.next.href} title={one.next.title}><span aria-hidden="true">→</span><span class="visually-hidden">Next: {one.next.title}</span></a>{/if}
		</nav>
	{:else}
		<nav class="series-nav" aria-label="#{one.tag}">
			<p class="where"><a href={one.href}>#{one.tag}</a> <span class="place">{one.place} of {one.count}</span></p>
			{#if one.previous || one.next}
				<div class="steps">
					{#if one.previous}<a class="step previous" rel="prev" href={one.previous.href}><span class="label"><span aria-hidden="true">←</span> Previous</span><span class="title">{one.previous.title}</span></a>{/if}
					{#if one.next}<a class="step next" rel="next" href={one.next.href}><span class="label">Next <span aria-hidden="true">→</span></span><span class="title">{one.next.title}</span></a>{/if}
				</div>
			{/if}
		</nav>
	{/if}
{/each}

<style>
	.series-mini {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-2);
		margin-block-end: var(--space-3);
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
		margin: 0;
		color: var(--text-secondary);
		font-size: var(--fs-sm);
	}

	.where a {
		color: inherit;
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
