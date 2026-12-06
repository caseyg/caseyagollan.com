<script module lang="ts">
	const round = (n: number) => Math.round(n * 100) / 100;
	/** "AI" as one stroked path, centred on (cx, cy) and h tall: the same letters on every sign. */
	function letters(cx: number, cy: number, h: number): string {
		const w = h * 0.84, gap = h * 0.42, x = cx - (w + gap) / 2, top = cy - h / 2, base = cy + h / 2, bar = base - h * 0.3;
		const at = (y: number) => ((base - y) / h) * (w / 2);
		return `M${round(x)} ${round(base)} ${round(x + w / 2)} ${round(top)} ${round(x + w)} ${round(base)}M${round(x + at(bar))} ${round(bar)}H${round(x + w - at(bar))}M${round(x + w + gap)} ${round(top)}V${round(base)}`;
	}
	// Each step has a shape of its own, so the sign reads without its colour: round, diamond, triangle, octagon.
	const SIGNS = {
		none: { shape: 'M12 2a10 10 0 1 0 0 20a10 10 0 1 0 0-20Z', ai: letters(12, 12, 6.6) },
		some: { shape: 'M12 2 22 12 12 22 2 12Z', ai: letters(12, 12, 5.8) },
		mostly: { shape: 'M12 3 22 20.5H2Z', ai: letters(12, 15.4, 5.8) },
		slop: { shape: 'M8 2.4h8L21.6 8v8L16 21.6H8L2.4 16V8Z', ai: letters(12, 12, 6.6) }
	} as const;
</script>

<script lang="ts">
	import { AI_LEVELS, type AiLevel } from '$lib/authorship';

	/**
	 * How much of a post is an AI's, as a sign. All four are one drawing: a filled shape with
	 * "AI" set in it, the shape and its colour changing by step (green round, yellow diamond,
	 * orange triangle, red octagon), and "AI" struck through on the first. Colours are the
	 * `--level-ai-*` tokens.
	 */
	let { level, label = false }: { level: AiLevel; /** The step's name beside the sign. */ label?: boolean } = $props();
	const name = $derived(AI_LEVELS[level].name);
	const sign = $derived(SIGNS[level]);
</script>

<span class="ai-level ai-level--{level}" role="img" aria-label={name} title={label ? undefined : name}>
	<svg viewBox="0 0 24 24" aria-hidden="true">
		<path class="shape" d={sign.shape} />
		<path class="ai" d={sign.ai} />
		{#if level === 'none'}
			<path class="gap" d="M6.2 17.8 17.8 6.2" />
			<path class="strike" d="M6.2 17.8 17.8 6.2" />
		{/if}
	</svg>
	{#if label}<span>{name}</span>{/if}
</span>

<style>
	.ai-level {
		display: inline-flex;
		align-items: center;
		gap: 0.35em;
	}

	svg {
		flex: none;
		width: 1.15em;
		height: 1.15em;
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	.ai-level--none { --sign: var(--level-ai-none); }
	.ai-level--some { --sign: var(--level-ai-some); }
	.ai-level--mostly { --sign: var(--level-ai-mostly); }
	.ai-level--slop { --sign: var(--level-ai-slop); }

	/* The stroke, in the fill's colour, rounds the corners. */
	.shape {
		fill: var(--sign);
		stroke: var(--sign);
		stroke-width: 2;
	}

	.ai,
	.strike {
		stroke: var(--level-ai-cut);
		stroke-width: 1.5;
	}

	.gap {
		stroke: var(--sign);
		stroke-width: 3.1;
		stroke-linecap: butt;
	}
</style>
