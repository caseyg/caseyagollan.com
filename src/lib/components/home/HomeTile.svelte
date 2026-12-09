<script lang="ts">
	import type { Snippet } from 'svelte';

	interface Props {
		children: Snippet;
		/** A link out in the tile's top corner, such as "Writing ↗". */
		more?: { label: string; href: string };
		/** `plain` is a hairline frame on the page's gray; `blue` is a pure blue block; `bare` has no frame, for a piece that brings its own (a note card). */
		tone?: 'plain' | 'blue' | 'bare';
		/** Degrees to lean the tile, for a pinned-up look. It straightens when pointed at. */
		tilt?: number;
		/** Lets the piece inside reach the tile's edges, as a picture or the graph does. */
		flush?: boolean;
		/** Keeps a long piece to a set height; a note card given `fill` fades out at the cut. */
		capped?: boolean;
		/** Grid area name, when a layout places tiles by name. */
		area?: string;
		id?: string;
		class?: string;
	}

	let { children, more, tone = 'plain', tilt = 0, flush = false, capped = false, area, id, class: className = '' }: Props = $props();
</script>

<!-- One piece of the homepage in a frame shared by every piece, so mixed things read as one set. -->
<div {id} class="home-tile home-tile--{tone} {className}" class:flush class:capped style:--tilt="{tilt}deg" style:grid-area={area}>
	{#if more}<a class="more" href={more.href}>{more.label} <span aria-hidden="true">↗</span></a>{/if}
	{@render children()}
</div>

<style>
	.home-tile {
		position: relative;
		box-sizing: border-box;
		min-width: 0;
		padding: var(--space-4);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--bg-primary);
		font-size: var(--fs-base);
		rotate: var(--tilt);
		transition: rotate 200ms cubic-bezier(0.23, 1, 0.32, 1);
		scroll-margin-top: calc(var(--nav-lane) + var(--space-4));
	}

	@media (hover: hover) and (pointer: fine) {
		.home-tile:hover {
			rotate: 0deg;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.home-tile {
			transition: none;
		}
	}

	.home-tile--blue {
		border-color: var(--accent);
		background: var(--accent);
		color: var(--text-primary);
	}

	.home-tile--bare {
		padding: 0;
		border: 0;
		background: none;
	}

	.flush {
		padding: 0;
		overflow: hidden;
	}

	.capped {
		display: grid;
		max-height: 24rem;
		overflow: hidden;
	}

	.more {
		position: absolute;
		top: var(--space-2);
		right: var(--space-3);
		z-index: 1;
		font-size: var(--fs-xs);
		color: var(--text-secondary);
		text-decoration: none;
	}

	.more:hover {
		color: var(--text-primary);
	}
</style>
