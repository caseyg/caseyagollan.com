<script lang="ts">
	import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from '@ui-sdk/svelte/collapsible';
	import { Heading, Icon } from '$lib/components/ui';
	import type { OutlineLine, SeriesProgress as Progress } from '$lib/tag-outline';
	import SeriesProgress from './SeriesProgress.svelte';
	import TagSeries from './TagSeries.svelte';

	export interface ShelfSeries {
		name: string;
		/** Its tag's page. */
		href: string;
		/** The start of its tag's description, as plain text. */
		summary?: string;
		progress: Progress;
		lines: OutlineLine[];
	}

	interface Props {
		series: ShelfSeries[];
	}

	let { series }: Props = $props();
</script>

<!-- The series among the tags, each with how far it has come, unfolding to its outline in place. -->
{#if series.length}
	<section class="series-shelf" aria-labelledby="series-shelf-heading">
		<Heading level={2} size="section" id="series-shelf-heading">Series</Heading>
		<ul>
			{#each series as one (one.href)}
				<li>
					<Collapsible class="series-shelf-item">
						<div class="line">
							<CollapsibleTrigger class="series-shelf-toggle" aria-label="Outline of {one.name}">
								<Icon name="chevron" size={14} />
							</CollapsibleTrigger>
							<a href={one.href} class="name">{one.name}</a>
							<SeriesProgress progress={one.progress} />
						</div>
						{#if one.summary}<p class="summary">{one.summary}</p>{/if}
						<CollapsiblePanel class="series-shelf-panel"><TagSeries lines={one.lines} label={one.name} tag={one.name} /></CollapsiblePanel>
					</Collapsible>
				</li>
			{/each}
		</ul>
	</section>
{/if}

<style>
	.series-shelf {
		margin-block-end: var(--space-7);
	}

	ul {
		display: grid;
		gap: var(--space-4);
		margin: var(--space-3) 0 0;
		padding: 0;
		list-style: none;
	}

	.line {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--space-2);
		row-gap: var(--space-1);
		margin-inline-start: calc(-1 * (18px + var(--space-1)));
	}

	.series-shelf :global(.series-shelf-toggle) {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 18px;
		height: 18px;
		margin-inline-end: calc(var(--space-1) - var(--space-2));
		padding: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: none;
		color: var(--text-muted);
		cursor: pointer;
		transform: rotate(-90deg);
		transition: transform var(--duration) var(--ease), color var(--duration) var(--ease);
	}

	.series-shelf :global(.series-shelf-toggle:hover) {
		color: var(--text-secondary);
	}

	.series-shelf :global(.series-shelf-toggle:focus-visible) {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	.series-shelf :global(.series-shelf-toggle[aria-expanded='true']) {
		transform: none;
	}

	.name {
		color: var(--text-primary);
		font-size: var(--fs-xl);
		font-weight: var(--fw-medium);
		text-decoration: none;
	}

	.name:hover {
		text-decoration: underline;
		text-underline-offset: var(--underline-offset);
	}

	.summary {
		margin: var(--space-1) 0 0;
		max-width: var(--measure);
		color: var(--text-secondary);
		font-size: var(--fs-sm);
		line-height: var(--lh-snug);
	}

	.series-shelf :global(.series-shelf-panel) {
		margin-block-start: var(--space-3);
	}

	@media (max-width: 640px) {
		.line {
			margin-inline-start: 0;
		}
	}
</style>
