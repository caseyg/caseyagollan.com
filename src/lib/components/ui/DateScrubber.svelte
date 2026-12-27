<script lang="ts">
	import Slider from './Slider.svelte';

	interface Props {
		/** The months to move between, as `YYYY-MM`, newest first: the top of the line is the newest. */
		months: string[];
		/** Where the page is among them: 2.5 is halfway through the third. */
		place: number;
		onscrub: (place: number) => void;
		/** Being dragged. Supports bind:held. */
		held?: boolean;
	}

	let { months, place, onscrub, held = $bindable(false) }: Props = $props();

	/** Least room between one year's label and the next, in pixels. */
	const LABEL_ROOM = 16;
	const NAMES = new Intl.DateTimeFormat('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

	let height = $state(0);

	const index = $derived(Math.max(0, Math.min(months.length - 1, Math.floor(place))));
	const down = (at: number) => (at / months.length) * 100;
	const name = $derived(NAMES.format(new Date(`${months[index]}-01T00:00:00Z`)));

	/** Each year at its newest month, leaving out those with no room for their label. */
	const years = $derived.by(() => {
		const labels: { year: string; at: number }[] = [];
		months.forEach((key, i) => {
			const year = key.slice(0, 4);
			if (i && months[i - 1].startsWith(year)) return;
			const at = down(i);
			const before = labels.at(-1);
			if (!before || ((at - before.at) / 100) * (height || 600) >= LABEL_ROOM) labels.push({ year, at });
		});
		return labels;
	});

	/** The first month of the year before the one shown, or of the year after it. */
	function year(step: 1 | -1): number {
		const starts = months.flatMap((key, i) => (i && months[i - 1].slice(0, 4) === key.slice(0, 4) ? [] : [i]));
		return step > 0 ? (starts.find((i) => i > index) ?? months.length - 1) : (starts.findLast((i) => i < index) ?? 0);
	}

	/** Keys move by whole months and years, as the slider alone would not. */
	function onkeydown(event: KeyboardEvent) {
		const to = {
			ArrowDown: () => index + 1,
			ArrowRight: () => index + 1,
			ArrowUp: () => index - 1,
			ArrowLeft: () => index - 1,
			PageDown: () => year(1),
			PageUp: () => year(-1),
			Home: () => 0,
			End: () => months.length - 1
		}[event.key];
		if (!to || event.metaKey || event.ctrlKey || event.altKey) return;
		event.preventDefault();
		event.stopPropagation();
		onscrub(Math.max(0, Math.min(months.length - 1, to())));
	}
</script>

<svelte:window onpointerup={() => (held = false)} onpointercancel={() => (held = false)} />

<!--
	A line down the right edge of the window for moving through a long list by date: drag the handle,
	press along the line, or use the keys (arrows for a month, Page Up and Page Down for a year). Every
	month takes the same room, so a quiet one is as easy to reach as a busy one. On a touch screen only the
	handle can be taken hold of, and the years show while it is, so the list under the line still scrolls
	and opens.
-->
<div class="date-scrubber" class:held role="group" aria-label="Jump to a month" onpointerdown={(event) => (held = !event.button)} onkeydowncapture={onkeydown}>
	<div class="years" bind:clientHeight={height} aria-hidden="true">
		{#each years as { year, at } (year)}<span class="year" style:top="{at}%">{year}</span>{/each}
		<span class="which" style:top="{down(place)}%">{name}</span>
	</div>
	<Slider orientation="vertical" label="Month" min={0} max={months.length} step={0.01} value={months.length - place} valueText={name} onchange={(value) => onscrub(months.length - value)} />
</div>

<style>
	.date-scrubber {
		position: fixed;
		z-index: var(--z-sticky);
		inset-block: calc(var(--nav-lane) + var(--space-5)) max(var(--space-5), env(safe-area-inset-bottom));
		right: 0;
		width: 3.25rem;
		pointer-events: none;
		-webkit-user-select: none;
		user-select: none;
	}

	/* The slider lies over the years, so a press on a year is a press on the line. */
	.date-scrubber :global(.slider-control) {
		width: 100%;
		justify-content: flex-end;
		padding-inline-end: var(--space-2);
	}

	/* Safari's own bar lies over the bottom of the window, and takes a finger that gets there. */
	@media (pointer: coarse) {
		.date-scrubber {
			inset-block-end: calc(env(safe-area-inset-bottom) + 5.5rem);
		}
	}

	.date-scrubber :global(.slider-track),
	.date-scrubber :global(.slider-indicator) {
		background: none;
	}

	.date-scrubber :global(.slider-thumb) {
		width: 0.5rem;
		height: 2rem;
		pointer-events: auto;
	}

	/* A handle a finger can find. */
	.date-scrubber :global(.slider-thumb)::before {
		content: '';
		position: absolute;
		inset: -0.5rem -0.75rem -0.5rem -1.75rem;
	}

	.years {
		position: absolute;
		/* The slider's own inset, so a year sits where its month does. */
		inset: 0.4375rem 0;
	}

	.year,
	.which {
		position: absolute;
		right: 1.375rem;
		transform: translateY(-50%);
		border-radius: var(--radius-full);
		font-variant-numeric: tabular-nums;
		line-height: 1;
		white-space: nowrap;
	}

	.year {
		padding: 2px var(--space-1);
		background: var(--bg-primary);
		color: var(--text-muted);
		font-size: var(--fs-xs);
		opacity: 0;
		transition: opacity var(--duration) var(--ease-out);
	}

	.which {
		padding: var(--space-2) var(--space-3);
		background: var(--text-primary);
		color: var(--bg-primary);
		font-size: var(--fs-sm);
		font-weight: var(--fw-medium);
		opacity: 0;
	}

	.held .year,
	.held .which,
	.date-scrubber:has(:focus-visible) .year,
	.date-scrubber:has(:focus-visible) .which {
		opacity: 1;
	}

	.held :global(.slider-thumb) {
		outline: none;
	}

	/* With a mouse the whole line can be pressed, and there is room for the years beside the list. */
	@media (hover: hover) and (pointer: fine) and (min-width: 900px) {
		.year {
			opacity: 1;
		}

		.date-scrubber :global(.slider-control) {
			pointer-events: auto;
		}
	}

	@media (prefers-reduced-motion: reduce) {
		.year {
			transition: none;
		}
	}

	@media print {
		.date-scrubber {
			display: none;
		}
	}
</style>
