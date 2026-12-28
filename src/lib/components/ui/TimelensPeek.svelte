<script lang="ts">
	import type { Snippet } from 'svelte';
	import { clockTime, frameAt, parseTimelens, timelensFile, type TimelensFrame } from '$lib/timelens';

	interface Props {
		/** Names the video's files in /timelens/. */
		id: string;
		/** The film's length in seconds, where it is known; otherwise the frames tell. */
		length?: number;
		/** Told how long the film is by its frames, once they are here. */
		onframes?: (end: number) => void;
		/** The strip that is pointed along. */
		children: Snippet;
	}

	let { id, length = 0, onframes, children }: Props = $props();

	let frames = $state.raw<TimelensFrame[]>([]);
	let strip: HTMLElement;
	/** Where the pointer is along the strip, 0 to 1, while a frame is shown for it. */
	let pointed = $state<number>();
	let wide = $state(0);
	/** How far the pointer is above the strip's foot. A finger would cover a frame beside it, so for touch it is the strip's top. */
	let raised = $state(0);

	const duration = $derived(length || frames.at(-1)?.to || 0);
	const frame = $derived(pointed === undefined ? undefined : frameAt(frames, pointed * duration));
	/** Centered on the pointer, but never past either end of the strip. */
	const left = $derived(frame && pointed !== undefined ? Math.max(0, Math.min(wide - frame.width, pointed * wide - frame.width / 2)) : 0);

	let asked = '';
	/** The frames are fetched once someone reaches for the strip. */
	async function load() {
		if (asked === id) return;
		const wanted = (asked = id);
		try {
			const response = await fetch(timelensFile(wanted, '.vtt'));
			if (!response.ok) throw new Error(String(response.status));
			const read = parseTimelens(await response.text());
			if (wanted !== id) return;
			frames = read;
			onframes?.(read.at(-1)?.to ?? 0);
		} catch {
			// The strip still works without them; the next reach asks again.
			asked = '';
		}
	}

	function point(event: PointerEvent) {
		void load();
		const box = strip.getBoundingClientRect();
		wide = box.width;
		raised = event.pointerType === 'touch' ? box.height : Math.max(0, Math.min(box.height, box.bottom - event.clientY));
		pointed = Math.max(0, Math.min(1, (event.clientX - box.left) / box.width));
	}

	function lift(event: PointerEvent) {
		if (event.pointerType !== 'mouse') pointed = undefined;
	}
</script>

<!-- Around a Timelens strip: pointing along it shows that moment's frame just above the pointer, which it follows both ways. -->
<div
	class="peek"
	role="presentation"
	bind:this={strip}
	onpointerenter={point}
	onpointermove={point}
	onpointerdown={point}
	onpointerup={lift}
	onpointercancel={() => (pointed = undefined)}
	onpointerleave={() => (pointed = undefined)}
>
	{@render children()}
	{#if frame && pointed !== undefined}
		<div class="frame" aria-hidden="true" style:width="{frame.width}px" style:height="{frame.height}px" style:left="{left}px" style:--raised="{raised}px" style:background-image="url('/timelens/{frame.file}')" style:background-position="{-frame.x}px {-frame.y}px">
			<span class="time">{clockTime(pointed * duration)}</span>
		</div>
	{/if}
</div>

<style>
	.peek {
		position: relative;
		height: 100%;
	}

	.frame {
		position: absolute;
		bottom: calc(var(--raised) + var(--space-2));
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
		line-height: 1;
		translate: -50%;
	}
</style>
