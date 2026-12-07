<script module lang="ts">
	export interface Pin<V> {
		key: string;
		value: V;
		/** Left edge, as a fraction of the board's width (0 to 1). */
		x: number;
		/** Top edge, in rem from the board's top. */
		y: number;
		/** Width in rem. */
		w: number;
		/** Degrees to lean it. */
		tilt?: number;
	}
</script>

<script lang="ts" generics="T">
	import type { Snippet } from 'svelte';


	interface Props {
		pins: Pin<T>[];
		item: Snippet<[T, Pin<T>]>;
		/** The board's height in rem; pieces may hang past it. */
		height: number;
		/** Names the board for assistive technology. */
		label?: string;
	}

	let { pins, item, height, label }: Props = $props();

	// Where each piece has been dragged to, in pixels from where it was pinned, and which was touched last.
	let moved = $state<Record<string, { dx: number; dy: number }>>({});
	let order = $state<string[]>([]);
	let drag: { key: string; x: number; y: number; dx: number; dy: number; id: number } | null = null;

	const INTERACTIVE = 'a, button, input, textarea, select, label, summary, [contenteditable], svg, canvas';

	function down(event: PointerEvent, key: string) {
		if (event.button !== 0 || (event.target as Element).closest(INTERACTIVE)) return;
		const at = moved[key] ?? { dx: 0, dy: 0 };
		drag = { key, x: event.clientX, y: event.clientY, dx: at.dx, dy: at.dy, id: event.pointerId };
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		order = [...order.filter((k) => k !== key), key];
	}

	function move(event: PointerEvent) {
		if (!drag || event.pointerId !== drag.id) return;
		moved[drag.key] = { dx: drag.dx + event.clientX - drag.x, dy: drag.dy + event.clientY - drag.y };
	}

	function up(event: PointerEvent) {
		if (drag?.id === event.pointerId) drag = null;
	}
</script>

<!--
	Pieces pinned where they were put, overlapping, each leaning a little. A piece is picked up by
	anything in it that isn't a link or a control, and stays where it is dropped until the page is left.
	Narrow screens get the pieces in one column, still leaning.
-->
<ul class="pin-board" style:--board-height="{height}rem" aria-label={label}>
	{#each pins as pin (pin.key)}
		{@const at = moved[pin.key]}
		<li
			class="pin"
			class:lifted={order.at(-1) === pin.key}
			style:--x={pin.x}
			style:--y="{pin.y}rem"
			style:--w="{pin.w}rem"
			style:--tilt="{pin.tilt ?? 0}deg"
			style:--dx="{at?.dx ?? 0}px"
			style:--dy="{at?.dy ?? 0}px"
			style:z-index={order.indexOf(pin.key) + 1}
			onpointerdown={(event) => down(event, pin.key)}
			onpointermove={move}
			onpointerup={up}
			onpointercancel={up}
		>
			{@render item(pin.value, pin)}
		</li>
	{/each}
</ul>

<style>
	.pin-board {
		position: relative;
		height: var(--board-height);
		margin: 0;
		padding: 0;
		list-style: none;
	}

	.pin {
		position: absolute;
		top: var(--y);
		left: calc(var(--x) * (100% - min(var(--w), 100%)));
		width: min(var(--w), 100%);
		translate: var(--dx) var(--dy);
		rotate: var(--tilt);
		cursor: grab;
		touch-action: pan-y;
		transition: rotate 200ms cubic-bezier(0.23, 1, 0.32, 1), scale 200ms cubic-bezier(0.23, 1, 0.32, 1);
	}

	.pin:active {
		cursor: grabbing;
	}

	.lifted {
		scale: 1.01;
		filter: drop-shadow(0 0.75rem 1.5rem rgb(0 0 0 / 0.25));
	}

	@media (hover: hover) and (pointer: fine) {
		.pin:hover {
			rotate: 0deg;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.pin {
			transition: none;
		}
	}

	@media (max-width: 700px) {
		.pin-board {
			display: grid;
			gap: var(--space-4);
			height: auto;
		}

		.pin {
			position: static;
			width: auto;
			translate: none;
			touch-action: auto;
			cursor: auto;
		}
	}
</style>
