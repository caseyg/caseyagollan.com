<script lang="ts">
	import Slider from './Slider.svelte';
	import Spinner from './Spinner.svelte';

	interface Props {
		/** The months to move between, as `YYYY-MM`, newest first: the top of the line is the newest. */
		months: string[];
		/** The month shown. */
		month: string;
		onpick: (month: string) => void;
		/** Taken hold of, before anything is picked. */
		onhold?: () => void;
		/** What was picked is on its way. */
		busy?: boolean;
		/** Being dragged. Supports bind:held. */
		held?: boolean;
	}

	let { months, month, onpick, onhold, busy = false, held = $bindable(false) }: Props = $props();

	/** Least room between one year's label and the next, in pixels. */
	const LABEL_ROOM = 16;

	let height = $state(0);

	const last = $derived(Math.max(0, months.length - 1));
	const index = $derived(Math.max(0, months.indexOf(month)));
	const place = (at: number) => (last ? (at / last) * 100 : 0);
	const name = (key: string) => new Date(`${key}-01T00:00:00Z`).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' });

	/** Each year at its newest month, leaving out those with no room for their label. */
	const years = $derived.by(() => {
		const labels: { year: string; at: number }[] = [];
		months.forEach((key, i) => {
			const year = key.slice(0, 4);
			if (i && months[i - 1].startsWith(year)) return;
			const at = place(i);
			const before = labels.at(-1);
			if (!before || ((at - before.at) / 100) * (height || 600) >= LABEL_ROOM) labels.push({ year, at });
		});
		return labels;
	});

	function hold(event: PointerEvent) {
		if (event.button) return;
		held = true;
		onhold?.();
	}
</script>

<svelte:window onpointerup={() => (held = false)} onpointercancel={() => (held = false)} />

<!--
	A line down the right edge of the window for jumping to any month of a long list: drag the handle,
	press along the line, or use the arrow keys (Page Up and Page Down move a year). Every month takes the
	same room, so a quiet one is as easy to reach as a busy one. On a touch screen only the handle can be
	taken hold of, and the years show while it is, so the list under the line still scrolls and opens.
-->
<div class="date-scrubber" class:held role="group" aria-label="Jump to a month" onpointerdown={hold}>
	<div class="years" bind:clientHeight={height} aria-hidden="true">
		{#each years as { year, at } (year)}<span class="year" style:top="{at}%">{year}</span>{/each}
		<span class="which" style:top="{place(index)}%">{name(month)}{#if busy}<Spinner label="Loading" size={14} />{/if}</span>
	</div>
	<Slider orientation="vertical" label="Month" min={0} max={last} largeStep={12} value={last - index} valueText={name(month)} onchange={(value) => onpick(months[last - value])} />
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
		display: flex;
		align-items: center;
		gap: var(--space-2);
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
