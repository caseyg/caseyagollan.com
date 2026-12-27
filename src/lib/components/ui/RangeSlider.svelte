<script lang="ts">
	import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from '@ui-sdk/svelte/slider';
	// Drawn as a Slider is: its styles are that component's, loaded with it.
	import './Slider.svelte';

	interface Props {
		/** The first and the last step picked; the same for one step. Supports bind:value. */
		value?: [number, number];
		min?: number;
		max?: number;
		/** Names each handle for assistive technology: “First year”, “Last year”. */
		labels: [string, string];
		/** What a step is in words, read out in place of the number. */
		valueText?: (value: number) => string;
		disabled?: boolean;
		onchange?: (value: [number, number]) => void;
		class?: string;
	}

	let { value = $bindable([0, 0]), min = 0, max = 100, labels, valueText, disabled = false, onchange, class: className = '' }: Props = $props();

	/** How near a handle a press takes hold of it, and how wide the stretch must be for its ends to be taken from inside it, in pixels. */
	const GRIP = 14;
	const ROOMY = 44;
	const steps = $derived(Math.max(1, max - min));
	let root: HTMLElement | undefined = $state();
	let drag: { end: 'low' | 'high' | 'both'; from: number; low: number; high: number } | undefined;

	const set = (low: number, high: number) => {
		if (low === value[0] && high === value[1]) return;
		value = [low, high];
		onchange?.([low, high]);
	};
	const clamp = (n: number, least: number, most: number) => Math.min(most, Math.max(least, n));
	/** Where a pointer is along the line, in steps: a step's own place runs half a step either side of its number. */
	const place = (event: PointerEvent) => {
		const track = root?.querySelector('.slider-track')?.getBoundingClientRect();
		return track?.width ? { at: min + ((event.clientX - track.left) / track.width) * steps, step: track.width / steps } : undefined;
	};
	function down(event: PointerEvent) {
		// The handles are told apart here, not by nearness alone as the library does: see the comment below.
		event.stopPropagation();
		if (disabled || event.button > 0) return;
		const here = place(event);
		if (!here) return;
		event.preventDefault();
		const [low, high] = value;
		const [start, end] = [low - 0.5, high + 0.5];
		const reach = GRIP / here.step;
		const roomy = (end - start) * here.step >= ROOMY;
		let hold: 'low' | 'high' | 'both' = 'both';
		if (here.at < start) hold = start - here.at <= reach ? 'low' : 'both';
		else if (here.at > end) hold = here.at - end <= reach ? 'high' : 'both';
		else if (roomy && here.at - start <= reach) hold = 'low';
		else if (roomy && end - here.at <= reach) hold = 'high';
		drag = { end: hold, from: here.at, low, high };
		if (hold === 'both' && (here.at < start || here.at > end)) {
			// A press off the stretch brings it there, as wide as it was.
			const to = clamp(Math.round(here.at - (high - low) / 2), min, max - (high - low));
			drag = { end: 'both', from: here.at, low: to, high: to + (high - low) };
			set(drag.low, drag.high);
		}
		(event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
		move(event);
	}
	function move(event: PointerEvent) {
		const here = drag && place(event);
		if (!drag || !here) return;
		if (drag.end === 'low') set(clamp(Math.round(here.at + 0.5), min, value[1]), value[1]);
		else if (drag.end === 'high') set(value[0], clamp(Math.round(here.at - 0.5), value[0], max));
		else {
			const low = clamp(drag.low + Math.round(here.at - drag.from), min, max - (drag.high - drag.low));
			set(low, low + (drag.high - drag.low));
		}
	}
	const up = () => (drag = undefined);
</script>

<!--
	A stretch of steps picked along a line. It is drawn as a window over the steps it holds, with a
	handle at each end, so one step is a window one step wide and never two handles on one spot. Drag a
	handle to move that end; drag the window (or press anywhere else on the line) to move it whole,
	as wide as it is. The arrow keys move a focused handle. The handles never pass each other.
-->
<div class="range" bind:this={root} style:--steps={steps} onpointerdowncapture={down} onpointermove={move} onpointerup={up} onpointercancel={up} role="presentation">
	<Slider
		class="slider slider--horizontal slider--range {className}"
		{value}
		{min}
		{max}
		step={1}
		{disabled}
		format={valueText}
		onValueChange={(next) => {
			const ends = next as number[];
			set(ends[0], ends[1]);
		}}
	>
		<SliderControl class="slider-control">
			<SliderTrack class="slider-track">
				<SliderIndicator class="slider-indicator" />
				<SliderThumb class="slider-thumb slider-thumb--low" index={0} aria-label={labels[0]} />
				<SliderThumb class="slider-thumb slider-thumb--high" index={1} aria-label={labels[1]} />
			</SliderTrack>
		</SliderControl>
	</Slider>
</div>

<style>
	.range {
		touch-action: none;
	}

	/* Half a step of room at each end, where the window over the first or the last step reaches. */
	.range :global(.slider-control) {
		padding-inline: 0.5rem;
	}

	.range :global(.slider-track) {
		container-type: inline-size;
	}

	/* The line runs between the middles of the first and last steps; half a step is this much of it. */
	.range :global(.slider-indicator),
	.range :global(.slider-thumb) {
		--half: calc(50cqw / var(--steps));
	}

	.range :global(.slider-indicator) {
		/* Half a step wider at each end than the handles' own places: the padding is drawn too. */
		box-sizing: content-box;
		margin-inline-start: calc(-1 * var(--half));
		padding-inline: var(--half);
		height: 0.5rem;
		margin-block: -2px;
		border-radius: 2px;
		background: var(--text-primary);
		opacity: 0.55;
	}

	.range :global(.slider-thumb) {
		width: 0.375rem;
		height: 1.125rem;
		border-radius: 2px;
	}

	.range :global(.slider-thumb--low) {
		/* Over the library's own inline centring, which this keeps. */
		translate: calc(-1 * var(--half)) -50% !important;
	}

	.range :global(.slider-thumb--high) {
		translate: var(--half) -50% !important;
	}
</style>
