<script lang="ts">
	import ChartTip, { roomAbove } from './ChartTip.svelte';

	interface Mark {
		/** Said in the tooltip: "March 2024". */
		label: string;
		/** Where pressing the mark goes, such as that month's page. */
		href?: string;
		/** What the mark counts, by name: a few items and how many more. */
		tip?: { items: { icon?: string; text: string }[]; more: number };
	}

	interface Props {
		/** One count per equal span of time, oldest first. */
		values: number[];
		/** Said in place of the picture, such as "Last in March 2024". Without it the strip is decoration. */
		label?: string;
		/** What each span with a count is, in the same places: pointing at a mark then names it, and pressing it follows its `href`. */
		marks?: (Mark | undefined)[];
	}

	let { values, label, marks }: Props = $props();

	const most = $derived(Math.max(1, ...values));
	// The square root keeps a single post visible beside a busy month.
	const drawn = $derived(values.map((value, index) => ({ index, strength: value ? 0.25 + 0.75 * Math.sqrt(value / most) : 0 })).filter(({ strength }) => strength));

	// Marks are a pixel or two wide, so the pointer takes the nearest one within reach.
	const REACH = 8;
	let strip: HTMLElement | undefined = $state();
	let active = $state<number | undefined>();
	function point(event: PointerEvent) {
		if (!strip || !marks) return;
		const box = strip.getBoundingClientRect();
		const each = box.width / Math.max(1, values.length);
		const at = (event.clientX - box.left) / each - 0.5;
		let near: number | undefined;
		for (const [index, mark] of marks.entries()) {
			if (mark && Math.abs(index - at) * each <= REACH && (near === undefined || Math.abs(index - at) < Math.abs(near - at))) near = index;
		}
		// A tap that chooses a mark only names it; the tap after it goes.
		if (event.type === 'pointerdown') chosen = event.pointerType === 'touch' && near !== active;
		active = near;
	}
	let chosen = false;
	function go(event: MouseEvent) {
		if (chosen) event.preventDefault();
		chosen = false;
	}
	// A finger lifting is not the pointer going away: what a tap chose stays until a tap somewhere else.
	const leave = (event: PointerEvent) => {
		if (event.pointerType !== 'touch') active = undefined;
	};
	$effect(() => {
		if (active === undefined) return;
		const away = (event: PointerEvent) => {
			if (!strip?.contains(event.target as Node)) active = undefined;
		};
		document.addEventListener('pointerdown', away);
		return () => document.removeEventListener('pointerdown', away);
	});
	const shown = $derived(active === undefined ? undefined : marks?.[active]);
	const place = $derived(active === undefined ? 0 : ((active + 0.5) / Math.max(1, values.length)) * 100);
</script>

<!--
	When something happened, at the size of a word: a mark for each span that has any, stronger where
	there were more. Given `marks`, pointing at one names what it counts and pressing it follows its
	link (on a touch screen the first tap names, the second goes, as on `BarChart`).
-->
{#snippet picture()}
	<svg class="time-strip" viewBox="0 0 {Math.max(1, values.length)} 1" preserveAspectRatio="none" role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : 'true'}>
		{#each drawn as mark (mark.index)}<rect x={mark.index} y="0" width="1" height="1" opacity={mark.strength.toFixed(2)} />{/each}
	</svg>
{/snippet}

{#if marks}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="marked" bind:this={strip} onpointermove={point} onpointerdown={point} onpointerleave={leave}>
		{@render picture()}
		{#if shown}
			<span class="at" style:left="{place}%"></span>
			{#if shown.href}<a class="go" href={shown.href} onclick={go} tabindex="-1" aria-label={shown.label} style:left="{place}%"></a>{/if}
			<div class="tip" use:roomAbove={shown} style:right="{100 - place}%"><ChartTip title={shown.label} items={shown.tip?.items} more={shown.tip?.more} /></div>
		{/if}
	</div>
{:else}
	{@render picture()}
{/if}

<style>
	.time-strip {
		display: block;
		width: 100%;
		min-width: 4rem;
		height: 0.875em;
		border-radius: 2px;
		background: var(--surface-sunken);
		shape-rendering: crispEdges;
	}

	rect {
		fill: var(--text-primary);
	}

	.marked {
		position: relative;
		/* A little taller than the picture, so the pointer need not be exact. */
		padding-block: var(--space-1);
		margin-block: calc(-1 * var(--space-1));
		touch-action: pan-y;
	}

	/* The mark being read, ringed. */
	.at {
		position: absolute;
		inset-block: 1px;
		width: 5px;
		margin-inline-start: -2.5px;
		border: 1px solid var(--text-primary);
		border-radius: 2px;
		pointer-events: none;
	}

	.go {
		position: absolute;
		inset-block: 0;
		width: 16px;
		margin-inline-start: -8px;
	}

	.tip {
		position: absolute;
		bottom: calc(100% + 2px);
		z-index: 2;
		pointer-events: none;
	}

	.tip:global(.below) {
		top: calc(100% + 2px);
		bottom: auto;
	}
</style>
