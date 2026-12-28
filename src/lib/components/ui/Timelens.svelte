<script lang="ts">
	import { Slider, SliderControl, SliderThumb, SliderTrack } from '@ui-sdk/svelte/slider';
	import type { Film } from '$lib/embed-player';
	import { clockTime, timelensFile } from '$lib/timelens';
	import TimelensPeek from './TimelensPeek.svelte';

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
	/** How long the frames say it is, until the film itself does. */
	let framed = $state(0);

	const duration = $derived(length || framed);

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

	function seek(to: number) {
		time = Math.max(0, Math.min(duration, to));
		video.currentTime = time;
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
<div class="timelens" role="presentation" onkeydowncapture={key}>
	<TimelensPeek {id} {length} onframes={(end) => (framed = end)}>
		<Slider class="timelens-slider" value={Math.min(time, duration)} min={0} max={duration || 1} step={0.01} largeStep={ARROW * 4} disabled={!duration} format={(value: number) => `${clockTime(value)} of ${clockTime(duration)}`} onValueChange={(next) => seek(Number(next))}>
			<SliderControl class="timelens-control">
				<SliderTrack class="timelens-track">
					<img src={timelensFile(id, '.jpg')} alt="" width="1000" height="100" draggable="false" loading="lazy" decoding="async" />
					<SliderThumb class="timelens-marker" aria-label="Position in the video" />
				</SliderTrack>
			</SliderControl>
		</Slider>
	</TimelensPeek>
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
</style>
