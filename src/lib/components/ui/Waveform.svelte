<script lang="ts">
	import { Slider, SliderControl, SliderThumb, SliderTrack } from '@ui-sdk/svelte/slider';
	import { RATE, exactClock, type Pause, type Trim } from '$lib/video-trim';

	type End = 'start' | 'end';
	interface Props {
		/** The loudest point of each hundredth of a second, from 0 to 1. */
		peaks: Float32Array;
		/** Where nobody is talking, shaded. */
		pauses?: Pause[];
		/** The seconds shown, which may run past the sound at either side. */
		from?: number;
		to: number;
		/** What is kept between the cuts; the rest is dimmed. */
		trim: Trim;
		/** The end being worked on. */
		active: End;
		/** Where it is playing, or stopped. */
		time?: number;
		/** A close look at one cut: a press anywhere puts it there, and only it can be moved. */
		close?: boolean;
		disabled?: boolean;
		/** A cut was taken hold of. */
		onhold?: (end: End) => void;
		/** Told where a cut is moved to; with the arrow keys, also which way it was going. */
		onmove?: (end: End, time: number, way?: 1 | -1) => void;
		/** The cut was let go of. */
		onrest?: () => void;
		/** Told where the sound was pressed, away from the cuts. */
		onseek?: (time: number) => void;
	}

	let { peaks, pauses = [], from = 0, to, trim, active, time, close = false, disabled = false, onhold, onmove, onrest, onseek }: Props = $props();

	/** Seconds an arrow key moves a cut, and Page Up and Page Down. */
	const STEP = 0.05;
	/** How near a cut a press takes hold of it, in pixels. */
	const GRIP = 22;
	const span = $derived(Math.max(0.01, to - from));
	const length = $derived(peaks.length / RATE);
	const across = (seconds: number) => `${((seconds - from) / span) * 100}%`;
	let width = $state(600);
	let root: HTMLElement | undefined = $state();
	let held = $state<End | 'time'>();
	let off = 0;

	/** The sound as one outline, a point for every other pixel, mirrored about its middle. */
	const outline = $derived.by(() => {
		const points = Math.max(50, Math.round(width / 2)), each = (span * RATE) / points;
		const heights: string[] = [], under: string[] = [];
		for (let point = 0; point < points; point++) {
			const first = from * RATE + point * each;
			let most = 0;
			for (let at = Math.max(0, Math.floor(first)); at < Math.min(peaks.length, Math.max(first + 1, first + each)); at++) most = Math.max(most, peaks[at]);
			// The root brings out quiet words, which would be a line beside loud ones.
			const inside = first >= 0 && first < peaks.length, tall = inside ? Math.max(0.6, Math.sqrt(most) * 46) : 0;
			const x = ((point + 0.5) / points) * 100;
			heights.push(`${x.toFixed(2)} ${(50 - tall).toFixed(1)}`);
			under.push(`${x.toFixed(2)} ${(50 + tall).toFixed(1)}`);
		}
		return `M${heights.join('L')}L${under.reverse().join('L')}Z`;
	});
	const shaded = $derived(pauses.filter(({ start, end }) => end > from && start < to));

	/** Puts the arrow keys on a cut. */
	export function focusCut(end: End) {
		(root?.querySelector(`.cut--${end} input`) as HTMLElement | null)?.focus({ preventScroll: true });
	}

	function place(event: PointerEvent) {
		const box = root?.getBoundingClientRect();
		return box?.width ? { at: from + ((event.clientX - box.left) / box.width) * span, pixel: span / box.width } : undefined;
	}
	function down(event: PointerEvent) {
		// The library would send the nearest cut to any press.
		event.stopPropagation();
		const here = place(event);
		if (disabled || event.button > 0 || !here) return;
		event.preventDefault();
		const reach = GRIP * here.pixel, toStart = Math.abs(here.at - trim.start), toEnd = Math.abs(here.at - trim.end);
		if (close) { held = active; off = Math.abs(here.at - trim[active]) <= reach ? here.at - trim[active] : 0; }
		else if (Math.min(toStart, toEnd) <= reach) { held = toStart < toEnd || (toStart === toEnd && here.at < trim.start) ? 'start' : 'end'; off = here.at - trim[held]; }
		else { held = 'time'; off = 0; }
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		if (held !== 'time') { focusCut(held); onhold?.(held); }
		move(event);
	}
	function move(event: PointerEvent) {
		const here = held && place(event);
		if (!here) return;
		if (held === 'time') onseek?.(Math.min(length, Math.max(0, here.at)));
		else onmove?.(held!, here.at - off);
	}
	function up() {
		if (held && held !== 'time') onrest?.();
		held = undefined;
	}
	/** The arrow keys, by way of the slider, which moves one of the two. */
	function keyed(next: number[]) {
		const end: End = next[0] !== trim.start ? 'start' : 'end', to = end === 'start' ? next[0] : next[1];
		if (to === trim[end]) return;
		onmove?.(end, to, to > trim[end] ? 1 : -1);
		onrest?.();
	}
</script>

<!--
	The sound of a video with a cut at each end. Drag a cut, or move the focused one with the arrow
	keys; press anywhere else to go there. `close` is a magnified look at one cut, moved by pressing
	or dragging anywhere; it repeats what the other has, so assistive technology passes over it.
-->
<div class="waveform" class:close class:holding={held && held !== 'time'} bind:this={root} bind:clientWidth={width} role="presentation" aria-hidden={close || undefined} onpointerdowncapture={down} onpointermove={move} onpointerup={up} onpointercancel={up}>
	<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
		{#each shaded as pause (pause.start)}<rect class="pause" x={((pause.start - from) / span) * 100} width={((pause.end - pause.start) / span) * 100} y="0" height="100" />{/each}
		<path d={outline} />
	</svg>
	<span class="cut-away" style:left="0" style:width={across(Math.max(from, trim.start))}></span>
	<span class="cut-away" style:left={across(Math.min(to, trim.end))} style:right="0"></span>
	{#if time !== undefined && time >= from && time <= to}<span class="now" style:left={across(time)}></span>{/if}
	{#if close}
		<span class="cut cut--{active} active" style:left={across(trim[active])}></span>
	{:else}
		<Slider class="cuts" value={[trim.start, trim.end]} min={0} max={length} step={STEP} largeStep={1} {disabled} format={exactClock} onValueChange={(next) => keyed(next as number[])}>
			<SliderControl class="cuts-control">
				<SliderTrack class="cuts-track">
					<SliderThumb class="cut cut--start{active === 'start' ? ' active' : ''}" index={0} aria-label="Start" />
					<SliderThumb class="cut cut--end{active === 'end' ? ' active' : ''}" index={1} aria-label="End" />
				</SliderTrack>
			</SliderControl>
		</Slider>
	{/if}
</div>

<style>
	.waveform {
		position: relative;
		block-size: 4rem;
		/* Room for the grip of a cut at either end. */
		margin-inline: 0.625rem;
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		cursor: pointer;
		touch-action: none;
		-webkit-user-select: none;
		user-select: none;
	}

	.close {
		block-size: 6rem;
		overflow: hidden;
		cursor: ew-resize;
	}

	.holding {
		cursor: ew-resize;
	}

	/* The room at either side takes presses too, so a cut at the very end can be taken hold of by its grip. */
	.waveform::before {
		content: '';
		position: absolute;
		inset: 0 -0.625rem;
	}

	svg {
		position: relative;
		display: block;
		inline-size: 100%;
		block-size: 100%;
		border-radius: inherit;
	}

	path {
		fill: var(--text-primary);
	}

	.pause {
		fill: var(--text-primary);
		opacity: 0.12;
	}

	.cut-away {
		position: absolute;
		inset-block: 0;
		background: color-mix(in srgb, var(--bg-primary) 75%, transparent);
		pointer-events: none;
	}

	.now {
		position: absolute;
		inset-block: 0;
		inline-size: 2px;
		margin-inline-start: -1px;
		background: var(--text-primary);
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.4);
		pointer-events: none;
	}

	.waveform :global(:is(.cuts, .cuts-control, .cuts-track)) {
		/* The library places its parts from a line of its own height. */
		position: absolute !important;
		inset: 0;
		display: block;
		block-size: auto;
	}

	/* A line on the moment itself, with a grip on the side that is cut away. */
	.waveform :global(.cut) {
		position: absolute;
		inset-block: 0;
		inline-size: 2px;
		block-size: 100%;
		border-radius: 0;
		background: var(--accent);
		cursor: ew-resize;
	}

	.close .cut {
		margin-inline-start: -1px;
	}

	.waveform :global(.cut::after) {
		content: '';
		position: absolute;
		inset-block: 0;
		inline-size: 0.625rem;
		background: inherit;
	}

	.waveform :global(.cut--start::after) {
		inset-inline-end: 0;
		border-radius: var(--radius-sm) 0 0 var(--radius-sm);
	}

	.waveform :global(.cut--end::after) {
		inset-inline-start: 0;
		border-radius: 0 var(--radius-sm) var(--radius-sm) 0;
	}

	.waveform:not(.close) :global(.cut:not(.active)) {
		background: var(--accent-hover);
	}

	.waveform :global(.cut:has(:focus-visible)) {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}
</style>
