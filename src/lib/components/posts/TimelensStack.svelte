<script lang="ts">
	import { TimelensPeek } from '$lib/components/ui';
	import type { GalleryItem } from '$lib/media-gallery';
	import { timelensFile } from '$lib/timelens';

	interface Props {
		/** Videos that have a timelens (`timeline`); any other is left out. */
		items: GalleryItem[];
		/** Names the list for assistive technology. */
		label: string;
	}

	let { items, label }: Props = $props();
</script>

<!--
	Videos as their timelenses, one under another, each linking to the post it is in: every column of a
	strip is one moment's colours. Pointing shows that moment's frame, and the date as on a `PhotoTile`.
-->
<ul class="stack" aria-label={label}>
	{#each items as { timeline, alt, by, date, href } (timeline)}
		{#if timeline}
			<li>
				<TimelensPeek id={timeline}>
					<a {href} draggable="false">
						<img src={timelensFile(timeline, '.jpg')} alt="{alt || `Video${by ? ` by ${by}` : ''}`}, {date}" width="1000" height="100" draggable="false" loading="lazy" decoding="async" />
						<span class="date">{date}{#if by}&ensp;{by}{/if}</span>
					</a>
				</TimelensPeek>
			</li>
		{/if}
	{/each}
</ul>

<style>
	.stack {
		display: grid;
		gap: var(--space-1);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	li {
		height: 4.5rem;
	}

	/* A finger moving up or down over a strip still scrolls the page; along it, the frames go by. */
	a {
		position: relative;
		display: block;
		height: 100%;
		border-radius: var(--radius-sm);
		touch-action: pan-y;
	}

	a:focus-visible {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	img {
		display: block;
		width: 100%;
		height: 100%;
		border-radius: var(--radius-sm);
		background: var(--surface-1);
		user-select: none;
	}

	.date {
		position: absolute;
		bottom: var(--space-2);
		left: var(--space-2);
		max-width: calc(100% - 2 * var(--space-2));
		overflow: hidden;
		padding: 0 var(--space-2);
		border-radius: var(--radius-full);
		background: rgb(128 128 128 / 0.85);
		color: var(--text-primary);
		font-size: var(--fs-xs);
		font-weight: var(--fw-medium);
		font-variant-numeric: tabular-nums;
		line-height: 1.6;
		text-overflow: ellipsis;
		white-space: nowrap;
		opacity: 0;
		transition: opacity var(--duration) var(--ease-out);
	}

	a:focus-visible .date {
		opacity: 1;
	}

	@media (hover: hover) and (pointer: fine) {
		a:hover .date {
			opacity: 1;
		}
	}

	@media (max-width: 600px) {
		li {
			height: 3.5rem;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.date {
			transition: none;
		}
	}
</style>
