<script lang="ts">
	import { Slider, SliderControl, SliderThumb, SliderTrack } from '@ui-sdk/svelte/slider';
	import type { Film } from '$lib/embed-player';
	import { clockTime, frameAt, parseTimelens, timelensFile, type TimelensFrame } from '$lib/timelens';

	interface Props {
		/** Names the video's files in /timelens/. */
		id: string;
		/** The player it follows and moves. */
		video: Film;
	}

	let { id, video }: Props = $props();

	/** Seconds an arrow key moves, as in most players. */
	const ARROW = 5;

	let time = $state(0);
	let length = $state(0);
	let frames = $state<TimelensFrame[]>([]);
	let strip: HTMLElement | undefined = $state();
	/** Where the pointer is along the strip, 0 to 1, while a frame is shown for it. */
	let pointed = $state<number>();
	let wide = $state(0);

	const duration = $derived(length || frames.at(-1)?.to || 0);
	const frame = $derived(pointed === undefined ? undefined : frameAt(frames, pointed * duration));
	/** Centered on the pointer, but never past either end of the strip. */
	const left = $derived(frame && pointed !== undefined ? Math.max(0, Math.min(wide - frame.width, pointed * wide - frame.width / 2)) : 0);

	$effect(() => {
		const film = video;
		let next = 0;
		const read = () => {
			time = film.currentTime;
			if (Number.isFinite(film.duration)) length = film.duration;
		};
		// The film's own events come four times a second, too few for a marker to glide.
		const follow = () => {
			cancelAnimationFrame(next);
			read();
			if (!film.paused && !film.ended) next = requestAnimationFrame(follow);
		};
		const events = ['loadedmetadata', 'durationchange', 'seeking', 'timeupdate', 'play', 'pause', 'ended'];
		for (const event of events) film.addEventListener(event, follow);
		follow();
		return () => {
			cancelAnimationFrame(next);
			for (const event of events) film.removeEventListener(event, follow);
		};
	});

	let asked = '';
	/** The frames are fetched once someone reaches for the strip. */
	async function load() {
		if (asked === id) return;
		const wanted = (asked = id);
		try {
			const response = await fetch(timelensFile(wanted, '.vtt'));
			if (!response.ok) throw new Error(String(response.status));
			const read = parseTimelens(await response.text());
			if (wanted === id) frames = read;
		} catch {
			// The strip still moves the film without them; the next reach asks again.
			asked = '';
		}
	}

	function seek(to: number) {
		time = Math.max(0, Math.min(duration, to));
		video.currentTime = time;
	}

	function point(event: PointerEvent) {
		void load();
		const box = strip!.getBoundingClientRect();
		wide = box.width;
		pointed = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
	}

	function lift(event: PointerEvent) {
		if (event.pointerType !== 'mouse') pointed = undefined;
	}

	function key(event: KeyboardEvent) {
		const way = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[event.key];
		if (!way || event.shiftKey || event.altKey || event.metaKey || event.ctrlKey) return;
		event.preventDefault();
		event.stopPropagation();
		seek(time + way * ARROW);
	}
</script>

<!-- A film's Timelens timeline: each column is one moment's colours. Pointing shows that moment's frame, pressing or dragging goes there. -->
<div
	class="timelens"
	role="presentation"
	bind:this={strip}
	onpointerenter={point}
	onpointermove={point}
	onpointerdown={point}
	onpointerup={lift}
	onpointercancel={() => (pointed = undefined)}
	onpointerleave={() => (pointed = undefined)}
	onkeydowncapture={key}
>
	<Slider class="timelens-slider" value={Math.min(time, duration)} min={0} max={duration || 1} step={0.01} largeStep={ARROW * 4} disabled={!duration} format={(value: number) => `${clockTime(value)} of ${clockTime(duration)}`} onValueChange={(next) => seek(Number(next))}>
		<SliderControl class="timelens-control">
			<SliderTrack class="timelens-track">
				<img src={timelensFile(id, '.jpg')} alt="" width="1000" height="100" draggable="false" loading="lazy" decoding="async" />
				<SliderThumb class="timelens-marker" aria-label="Position in the video" />
			</SliderTrack>
		</SliderControl>
	</Slider>
	{#if frame && pointed !== undefined}
		<div class="frame" aria-hidden="true" style:width="{frame.width}px" style:height="{frame.height}px" style:left="{left}px" style:background-image="url('/timelens/{frame.file}')" style:background-position="{-frame.x}px {-frame.y}px">
			<span class="time">{clockTime(pointed * duration)}</span>
		</div>
	{/if}
</div>

<style>
	.timelens {
		position: relative;
		height: 100%;
		line-height: 1;
	}

	.timelens :global(:is(.timelens-slider, .timelens-control, .timelens-track)) {
		display: block;
		position: relative;
		width: 100%;
		height: 100%;
	}

	/* A finger moving up or down over it still scrolls the page. */
	.timelens :global(.timelens-control) {
		cursor: pointer;
		touch-action: pan-y;
	}

	/* Over the spacing and corners that words' and saved posts' pictures get. */
	.timelens img {
		display: block;
		width: 100%;
		max-width: none;
		height: 100%;
		margin: 0;
		border: 0;
		border-radius: var(--radius-sm);
		background: var(--surface-sunken);
		user-select: none;
		-webkit-user-drag: none;
	}

	/* White with a dark edge, to stand out on any colour. */
	.timelens :global(.timelens-marker) {
		width: 3px;
		height: calc(100% + 4px);
		border-radius: var(--radius-full);
		background: #fff;
		box-shadow: 0 0 0 1px rgb(0 0 0 / 0.55);
	}

	.timelens :global(.timelens-marker:has(:focus-visible)) {
		outline: var(--focus-ring);
		outline-offset: 2px;
	}

	.frame {
		position: absolute;
		bottom: calc(100% + var(--space-2));
		z-index: var(--z-sticky);
		border-radius: var(--radius-sm);
		background-color: #000;
		box-shadow: 0 0 0 1px rgb(255 255 255 / 0.4), 0 2px 10px rgb(0 0 0 / 0.5);
		pointer-events: none;
	}

	.time {
		position: absolute;
		bottom: var(--space-1);
		left: 50%;
		padding: 2px var(--space-2);
		border-radius: var(--radius-full);
		background: rgb(0 0 0 / 0.7);
		color: #fff;
		font-size: var(--fs-xs);
		font-variant-numeric: tabular-nums;
		translate: -50%;
	}
</style>
