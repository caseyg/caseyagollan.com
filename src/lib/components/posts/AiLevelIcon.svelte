<script module lang="ts">
	const round = (n: number) => Math.round(n * 100) / 100;
	/** "AI" as one stroked path, centred on (cx, cy) and h tall: the same letters on every sign. */
	function letters(cx: number, cy: number, h: number): string {
		const w = h * 0.84, gap = h * 0.42, x = cx - (w + gap) / 2, top = cy - h / 2, base = cy + h / 2, bar = base - h * 0.3;
		const at = (y: number) => ((base - y) / h) * (w / 2);
		return `M${round(x)} ${round(base)} ${round(x + w / 2)} ${round(top)} ${round(x + w)} ${round(base)}M${round(x + at(bar))} ${round(bar)}H${round(x + w - at(bar))}M${round(x + w + gap)} ${round(top)}V${round(base)}`;
	}
	// Shapes and colours follow safety signs (ISO 3864, ANSI Z535): a green square for a safe
	// condition, the yellow warning triangle with its black band, an orange diamond for the next
	// step up (ANSI's "warning" orange on a hazard diamond), and red with white for danger.
	const SIGNS = {
		none: { shape: 'M3 3h18v18H3Z', ai: letters(12, 12, 7.4) },
		some: { shape: 'M12 3.4 21.6 20H2.4Z', ai: letters(12, 15.2, 5) },
		mostly: { shape: 'M12 2.6 21.4 12 12 21.4 2.6 12Z', ai: letters(12, 12, 5.6) },
		slop: { shape: 'M8.1 2.6h7.8l5.5 5.5v7.8l-5.5 5.5H8.1l-5.5-5.5V8.1Z', ai: letters(12, 12, 7) }
	} as const;
</script>

<script lang="ts">
	import { AI_LEVELS, type AiLevel } from '$lib/authorship';

	/**
	 * How much of a post is an AI's, as a sign drawn the way safety signs are (ISO 3864 shapes,
	 * ANSI Z535 colours): each a shape that says "AI", in green, yellow, orange, red, with the
	 * letters struck through on the first. With `label`, the step's name follows as a signal
	 * word panel in the same colour. Colours are the `--level-ai-*` tokens.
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
	{#if label}<span class="word">{name}</span>{/if}
</span>

<style>
	.ai-level {
		display: inline-flex;
		align-items: center;
		gap: 0.4em;
	}

	svg {
		flex: none;
		width: 1.25em;
		height: 1.25em;
		fill: none;
		stroke-linecap: round;
		stroke-linejoin: round;
	}

	/* Green and red carry white, yellow and orange black, as the standards set them. */
	.ai-level--none { --sign: var(--level-ai-none); --ink: white; --band: var(--level-ai-none); }
	.ai-level--some { --sign: var(--level-ai-some); --ink: var(--level-ai-cut); --band: var(--level-ai-cut); }
	.ai-level--mostly { --sign: var(--level-ai-mostly); --ink: var(--level-ai-cut); --band: var(--level-ai-cut); }
	.ai-level--slop { --sign: var(--level-ai-slop); --ink: white; --band: var(--level-ai-slop); }

	/* The band rounds the corners; on the warning signs it is the black border. */
	.shape {
		fill: var(--sign);
		stroke: var(--band);
		stroke-width: 1.6;
	}

	.ai,
	.strike {
		stroke: var(--ink);
		stroke-width: 1.5;
	}

	.gap {
		stroke: var(--sign);
		stroke-width: 3.1;
		stroke-linecap: butt;
	}

	/* The name as a signal word: bold capitals on the sign's colour. */
	.word {
		padding: 0.1em 0.45em;
		border-radius: var(--radius-sm);
		background: var(--sign);
		color: var(--ink);
		font-size: 0.8em;
		font-weight: 700;
		letter-spacing: 0.04em;
		text-transform: uppercase;
	}
</style>
