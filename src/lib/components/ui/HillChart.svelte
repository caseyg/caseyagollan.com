<script module lang="ts">
	export interface HillChartDot {
		key: string;
		label: string;
		/** 0 (had an idea) to 100 (sent): how far along the scribble. */
		x: number;
		/** Where pressing the dot goes, when the chart is editable. */
		href?: string;
		/** The one this page is about: drawn larger, its label stronger. */
		current?: boolean;
	}
</script>

<script lang="ts">
	import { onDestroy } from 'svelte';
	import { bindDrag, dragThreshold } from '@ui-sdk/core';
	import { MESS_H, MESS_LABELS, MESS_W, messPath, messPoint, messStage, nearestPlace, pileDots } from '$lib/draft-hill';

	interface Props {
		dots: HillChartDot[];
		/** Names the chart for assistive technology. */
		label: string;
		/** Dots can be dragged along the scribble (or moved with the arrow keys), and each dot and its label is a link. */
		editable?: boolean;
		/** `always` writes each dot's label beside it; `hover` shows it on hover, focus or a tap. Editable charts default to `always`. */
		labels?: 'always' | 'hover';
		/** What the start, the tangle and the end mean. */
		stages?: readonly [string, string, string];
		/** Less height, for a panel. */
		compact?: boolean;
		/** A dot was let go at a new place, or moved by a key. */
		onmove?: (key: string, x: number) => void;
		/** A dot was right-clicked (or its menu key pressed), at this point in the window. */
		onmenu?: (key: string, point: { x: number; y: number }) => void;
	}

	let { dots, label, editable = false, labels, stages = MESS_LABELS, compact = false, onmove, onmenu }: Props = $props();

	const uid = $props.id();
	let plot: HTMLElement | undefined = $state();
	/** The plot's width in pixels, a phone's until it is measured. */
	let width = $state(0);
	let dragging = $state<{ key: string; x: number } | null>(null);
	/** The dot whose label a tap brought up, where there is no hover. */
	let shown = $state<string | null>(null);
	let stop: (() => void) | undefined;
	onDestroy(() => stop?.());

	const placed = $derived.by(() => {
		const xs = dots.map((dot) => (dragging?.key === dot.key ? dragging.x : dot.x));
		const spots = pileDots(xs, width || 320);
		return dots.map((dot, index) => ({ ...dot, x: xs[index], ...spots[index], at: messPoint(xs[index]) }));
	});

	// The scribble in its box, stretched to the plot (which keeps the box's shape), so a dot at its place sits on the line.
	const path = messPath();

	function press(event: PointerEvent, dot: HillChartDot) {
		if (!editable || event.button !== 0 || !plot) return;
		const box = plot.getBoundingClientRect();
		const key = dot.key;
		let place = dot.x;
		stop?.();
		stop = bindDrag(event.currentTarget as HTMLElement, event, {
			threshold: dragThreshold,
			cancelOnEscape: true,
			onMove: ({ x, y }) => {
				// Follows the strand the dot is on, so a drag winds through the loops.
				place = nearestPlace(((x - box.left) / box.width) * MESS_W, ((y - box.top) / box.height) * MESS_H, place);
				dragging = { key, x: place };
			},
			onEnd: (_event, canceled) => {
				const drop = dragging;
				dragging = null;
				if (drop && !canceled) onmove?.(drop.key, drop.x);
			}
		});
	}

	function keydown(event: KeyboardEvent, dot: HillChartDot) {
		if (!editable || event.metaKey || event.ctrlKey || event.altKey) return;
		const step = event.shiftKey ? 10 : 1;
		const to = { ArrowRight: dot.x + step, ArrowUp: dot.x + step, ArrowLeft: dot.x - step, ArrowDown: dot.x - step, Home: 0, End: 100 }[event.key];
		if (to === undefined) return;
		event.preventDefault();
		onmove?.(dot.key, Math.min(100, Math.max(0, Math.round(to))));
	}

	function menu(event: MouseEvent, key: string) {
		if (!onmenu) return;
		event.preventDefault();
		// A menu key reports no pointer: open at the dot.
		const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
		onmenu(key, event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : { x: box.left + box.width / 2, y: box.bottom });
	}

	const name = (dot: { label: string; x: number }) => `${dot.label}: ${stages[messStage(dot.x)]}, ${Math.round(dot.x)} of 100`;
</script>

<!--
	A hill chart drawn as the messy middle: a line out of an idea, a tangle of loops that doubles
	back on itself, and a clean run to the end. Dots sit on the scribble by how far along it they
	are; the plot keeps the scribble's shape at any width.
-->
<figure class="hill" class:compact class:editable data-labels={labels ?? (editable ? 'always' : 'hover')} aria-label={label}>
	<div class="plot" bind:this={plot} bind:clientWidth={width}>
		<svg viewBox="0 0 {MESS_W} {MESS_H}" preserveAspectRatio="none" aria-hidden="true">
			<path class="curve" d={path} />
		</svg>
		<ul class="dots">
			{#each placed as dot (dot.key)}
				<li
					class="place"
					class:end={dot.at.x > MESS_W * 0.55}
					class:current={dot.current}
					class:crowded={dot.crowded}
					class:dragging={dragging?.key === dot.key}
					class:shown={shown === dot.key}
					style:--x="{(dot.at.x / MESS_W) * 100}%"
					style:--y="{(dot.at.y / MESS_H) * 100}%"
					style:--level={dot.level}
					style:--column={dot.at.x > MESS_W * 0.55 ? -dot.column : dot.column}
				>
					{#if editable}
						<a
							class="dot"
							href={dot.href ?? '#'}
							draggable="false"
							data-no-pull
							aria-label={name(dot)}
							aria-describedby="{uid}-keys"
							aria-current={dot.current ? 'true' : undefined}
							onpointerdown={(event) => press(event, dot)}
							onkeydown={(event) => keydown(event, dot)}
							oncontextmenu={(event) => menu(event, dot.key)}
						></a>
					{:else}
						<button class="dot" type="button" aria-label={dot.label} onclick={() => (shown = shown === dot.key ? null : dot.key)} onblur={() => (shown = null)}></button>
					{/if}
					{#if editable}
						<!-- The same link as the dot, for a pointer: the dot is the one a keyboard and a screen reader meet. -->
						<a class="label" href={dot.href ?? '#'} draggable="false" data-no-pull tabindex="-1" aria-hidden="true" onpointerdown={(event) => press(event, dot)} oncontextmenu={(event) => menu(event, dot.key)}>{dot.label}</a>
					{:else}
						<span class="label" aria-hidden="true">{dot.label}</span>
					{/if}
				</li>
			{/each}
		</ul>
	</div>
	<figcaption class="sides" aria-hidden="true">{#each stages as stage (stage)}<span>{stage}</span>{/each}</figcaption>
	{#if editable}<p id="{uid}-keys" class="visually-hidden">Left and Right move it along the line, Shift for bigger steps. Right-click for more.</p>{/if}
</figure>

<style>
	.hill {
		--dot: 0.875rem;
		margin: 0;
		/* Room for dots stacked over the scribble's top. */
		padding: calc(var(--dot) * 2) 0 0;
		max-width: 48rem;
	}
	.compact { max-width: 28rem; }

	.plot {
		position: relative;
		/* The scribble's own shape, so its loops stay round. */
		aspect-ratio: 4 / 1;
	}

	svg {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		overflow: visible;
	}
	.curve {
		fill: none;
		stroke: var(--border-strong);
		stroke-width: 1.5;
		stroke-linecap: round;
		stroke-linejoin: round;
		vector-effect: non-scaling-stroke;
	}

	.dots {
		position: absolute;
		inset: 0;
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.place {
		position: absolute;
		--pitch: calc(var(--dot) + 3px);
		left: calc(var(--x) + var(--column) * var(--pitch));
		top: calc(var(--y) - var(--level) * var(--pitch));
		display: flex;
		align-items: center;
		width: 0;
		height: 0;
		transition: left 200ms var(--ease-out), top 200ms var(--ease-out);
	}
	.place.dragging { transition: none; z-index: 2; }
	.place:hover, .place:focus-within, .place.shown { z-index: 1; }

	.dot {
		box-sizing: border-box;
		flex: none;
		width: var(--dot);
		height: var(--dot);
		margin-inline-start: calc(var(--dot) / -2);
		padding: 0;
		border: 2px solid var(--bg-primary);
		border-radius: var(--radius-full);
		background: var(--text-primary);
		cursor: default;
		touch-action: none;
		-webkit-touch-callout: none;
		user-select: none;
		transition: scale var(--duration) var(--ease-out);
	}
	/* A dot is small; its hit area is not. */
	.dot::after {
		content: '';
		position: absolute;
		inset: calc(var(--dot) * -0.9) auto auto calc(var(--dot) * -1.4);
		width: calc(var(--dot) * 2.8);
		height: calc(var(--dot) * 1.8);
	}
	/* In a pile with dots on every side, each keeps to its own square. */
	.crowded .dot::after {
		inset: calc(var(--pitch) / -2) auto auto calc(var(--pitch) / -2);
		width: var(--pitch);
		height: var(--pitch);
	}
	.editable .dot { cursor: grab; }
	.dragging .dot, .current.dragging .dot { cursor: grabbing; scale: 1.5; }
	.dot:focus-visible { outline: 2px solid var(--text-primary); outline-offset: 2px; }
	.current .dot { scale: 1.4; }
	@media (hover: hover) {
		.place:not(.current, .dragging) .dot:hover { scale: 1.15; }
	}

	.label {
		flex: none;
		max-width: min(14rem, 42vw);
		margin-inline-start: var(--space-1);
		padding: 1px var(--space-1);
		overflow: hidden;
		border-radius: var(--radius-sm);
		color: var(--text-secondary);
		font-size: var(--fs-xs);
		line-height: var(--lh-snug);
		text-overflow: ellipsis;
		white-space: nowrap;
		pointer-events: none;
		text-decoration: none;
	}
	a.label { pointer-events: auto; cursor: pointer; touch-action: none; user-select: none; -webkit-touch-callout: none; }
	.dragging a.label { cursor: grabbing; }
	@media (hover: hover) {
		a.label:hover { color: var(--text-primary); text-decoration: underline; text-underline-offset: var(--underline-offset); }
	}
	/* A halo where the scribble passes behind. */
	[data-labels='always'] .label {
		text-shadow: 0 0 2px var(--bg-primary), 0 0 3px var(--bg-primary), 0 0 4px var(--bg-primary), 0 0 5px var(--bg-primary);
	}
	.current .label { color: var(--text-primary); font-weight: var(--fw-medium); }
	/* Past the middle, a label reads back toward it so it stays inside the chart. */
	.place.end { flex-direction: row-reverse; }
	.place.end .dot { margin-inline-start: 0; margin-inline-end: calc(var(--dot) / -2); }
	.place.end .label { margin-inline: 0 var(--space-1); }

	[data-labels='hover'] .label,
	.crowded:not(.current, .dragging) .label {
		/* Solid, so dots and lines behind don't show through the words. */
		background: linear-gradient(var(--surface-sunken), var(--surface-sunken)) var(--bg-primary);
		color: var(--text-primary);
		opacity: 0;
		transition: opacity var(--duration) var(--ease-out);
	}
	[data-labels='hover'] .place:hover .label,
	[data-labels='hover'] .place:focus-within .label,
	[data-labels='hover'] .place.shown .label,
	.crowded:not(.current, .dragging):hover .label,
	.crowded:not(.current, .dragging):focus-within .label { opacity: 1; }
	/* A pile's labels would run over its other dots: they show for one dot at a time, and never take its neighbours' presses. */
	.crowded .label { pointer-events: none; }

	.sides {
		display: grid;
		grid-template-columns: auto 1fr auto;
		gap: var(--space-3);
		align-items: start;
		margin-top: var(--space-1);
		color: var(--text-muted);
		font-size: var(--fs-2xs);
		letter-spacing: var(--tracking-wide);
		line-height: var(--lh-snug);
		text-align: center;
		text-transform: uppercase;
	}
	.sides > :first-child { text-align: start; }
	.sides > :last-child { text-align: end; }

	@media (prefers-reduced-motion: reduce) {
		.place, .dot, .label { transition: none; }
	}
</style>
