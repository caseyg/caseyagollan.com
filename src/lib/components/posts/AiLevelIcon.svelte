<script module lang="ts">
	// Shapes and colours follow safety signs (ISO 3864, ANSI Z535): a green prohibition ring
	// for none (drawn below), the yellow warning triangle with its black band, an orange diamond for the next
	// step up (ANSI's "warning" orange on a hazard diamond), and red with white for danger.
	// All four are drawn on one 24-unit grid with the same "AI", set in the site's own type at
	// one size; `y` is its baseline, which only the triangle sets lower.
	const SIGNS = {
		none: { shape: '', y: 0 },
		some: { shape: 'M12 2.4 22.4 20.6H1.6Z', y: 18.4 },
		mostly: { shape: 'M12 1.4 22.6 12 12 22.6 1.4 12Z', y: 15 },
		slop: { shape: 'M7.6 1.5h8.8l6.1 6.1v8.8l-6.1 6.1H7.6l-6.1-6.1V7.6Z', y: 15 }
	} as const;
</script>

<script lang="ts">
	import { AI_LEVELS, type AiLevel } from '$lib/authorship';
	import generic from '../../../../static/logos/ai/ai.svg?raw';
	import chatgpt from '../../../../static/logos/ai/chatgpt.svg?raw';
	import claude from '../../../../static/logos/ai/claude.svg?raw';
	import gemini from '../../../../static/logos/ai/gemini.svg?raw';

	// What "No AI" crosses out, one after another: any AI, then OpenAI's, Anthropic's and Google's marks.
	const CROSSED = [generic, chatgpt, claude, gemini].map((svg) => svg.replace(/^[\s\S]*?<svg[^>]*>|<title>[^<]*<\/title>|<\/svg>\s*$/g, ''));

	/**
	 * How much of a post is an AI's, as a sign drawn the way safety signs are (ISO 3864 shapes,
	 * ANSI Z535 colours): each a shape that says "AI", in green, yellow, orange, red, the first a
	 * prohibition ring over makers' marks that take turns. With `label` it is a signal word panel: the name on
	 * the sign's colour, the sign in the panel's ink before it, or (`'apart'`) the sign as
	 * drawn, standing before the highlighted name, or (`'header'`) the name alone drawn as the header
	 * of a classic OSHA sign: white on green, yellow on a black panel, orange on a black
	 * lozenge, white in a red oval on black. Colours are the `--level-ai-*`
	 * tokens.
	 */
	let { level, label = false }: { level: AiLevel; /** The step's name with the sign: `true` sets both in one panel, `'apart'` stands the sign beside the highlighted name, `'header'` is the name alone as a classic sign header. */ label?: boolean | 'apart' | 'header' } = $props();
	const name = $derived(AI_LEVELS[level].name);
	const sign = $derived(SIGNS[level]);
</script>

<span class="ai-level ai-level--{level}" class:panel={label === true} class:apart={label === 'apart'} class:header={label === 'header'} role="img" aria-label={name} title={label ? undefined : name}>
	{#if label !== 'header'}
	<svg viewBox="0 0 24 24" aria-hidden="true">
		{#if level === 'none'}
			<!-- The prohibition sign: makers' marks take turns under the ring and its bar. -->
			{#each CROSSED as mark, index (index)}<g class="mark" style:animation-delay="{index * 2}s" transform="translate(5.4 5.4) scale(0.55)">{@html mark}</g>{/each}
			<circle class="edge" cx="12" cy="12" r="9.6" />
			<path class="edge" d="M5.2 18.8 18.8 5.2" />
			<circle class="ring" cx="12" cy="12" r="9.6" />
			<path class="ring" d="M5.2 18.8 18.8 5.2" />
		{:else}
			<path class="shape" d={sign.shape} />
			<text x="12" y={sign.y} text-anchor="middle">AI</text>
		{/if}
	</svg>
	{/if}
	{#if label}<span class="word">{name}</span>{/if}
</span>

<style>
	.ai-level {
		display: inline-flex;
		align-items: center;
		vertical-align: -0.2em;
	}

	svg {
		flex: none;
		width: 1.15em;
		height: 1.15em;
	}

	/* Green and red carry white letters, yellow and orange black, as the standards set them;
	   all four wear the same black band, so they read as one set. */
	.ai-level--none { --sign: var(--level-ai-none); --ink: white; --band: var(--level-ai-cut); }
	.ai-level--some { --sign: var(--level-ai-some); --ink: var(--level-ai-cut); --band: var(--level-ai-cut); }
	.ai-level--mostly { --sign: var(--level-ai-mostly); --ink: var(--level-ai-cut); --band: var(--level-ai-cut); }
	.ai-level--slop { --sign: var(--level-ai-slop); --ink: white; --band: var(--level-ai-cut); }

	.shape {
		fill: var(--sign);
		stroke: var(--band, var(--sign));
		stroke-width: 1.4;
		stroke-linejoin: miter;
	}

	/* No AI: a green ring and bar with the same black edge as the other signs, over a mark in
	   the text's own colour. The marks cross-fade in turn, eight seconds a round. */
	.edge,
	.ring {
		fill: none;
	}

	.edge {
		stroke: var(--level-ai-cut);
		stroke-width: 3.6;
	}

	.ring {
		stroke: var(--sign);
		stroke-width: 2.2;
	}

	.mark {
		fill: var(--text-primary);
		opacity: 0;
		animation: ai-level-turn 8s infinite;
	}

	@keyframes ai-level-turn {
		0%, 29%, 100% { opacity: 0; }
		4%, 25% { opacity: 1; }
	}

	/* Still for anyone who asks for less motion: the generic mark alone. */
	@media (prefers-reduced-motion: reduce) {
		.mark {
			animation: none;
		}

		.mark:first-of-type {
			opacity: 1;
		}
	}

	text {
		fill: var(--ink);
		font-family: var(--font-sans);
		font-size: 8.6px;
		font-weight: 700;
		letter-spacing: 0.02em;
	}


	/* A signal word panel: the name on the sign's colour, the sign before it in the panel's ink. */
	.panel {
		gap: 0.4em;
		padding: 0.15em 0.5em 0.15em 0.4em;
		border-radius: 2px;
		background: var(--sign);
		color: var(--ink);
		vertical-align: baseline;
	}

	.panel .shape {
		fill: var(--ink);
		stroke: var(--ink);
	}

	.panel text {
		fill: var(--sign);
	}

	/* On the green panel the ring is the panel's white, its edge the panel's green, which
	   keeps the bar clear of the mark. */
	.panel .edge {
		stroke: var(--sign);
	}

	.panel .ring {
		stroke: var(--ink);
	}

	.panel .mark {
		fill: var(--ink);
	}


	/* The sign as drawn, then the name on its highlight, the two the same height. */
	.apart {
		gap: 0.4em;
		vertical-align: baseline;
	}

	.apart svg {
		width: 1.3em;
		height: 1.3em;
	}

	.apart .word {
		padding: 0.15em 0.5em;
		border-radius: 2px;
		background: var(--sign);
		color: var(--ink);
	}

	/* Classic sign headers: a frame in one colour, the name on a panel set inside it. */
	.header {
		padding: 0.14em;
		border-radius: 2px;
		background: var(--frame);
		vertical-align: baseline;
	}

	.header .word {
		padding: 0.12em 0.6em;
		background: var(--plate);
		color: var(--letters);
	}

	.header.ai-level--none { --frame: var(--level-ai-none); --plate: var(--level-ai-none); --letters: white; }
	.header.ai-level--some { --frame: var(--level-ai-some); --plate: var(--level-ai-cut); --letters: var(--level-ai-some); }
	.header.ai-level--mostly { --frame: var(--level-ai-mostly); --plate: var(--level-ai-cut); --letters: var(--level-ai-mostly); }
	.header.ai-level--slop { --frame: var(--level-ai-cut); --plate: var(--level-ai-slop); --letters: white; }

	/* Warning's black lozenge, pointed at both ends. */
	.header.ai-level--mostly .word {
		padding-inline: 0.9em;
		clip-path: polygon(0.55em 0, calc(100% - 0.55em) 0, 100% 50%, calc(100% - 0.55em) 100%, 0.55em 100%, 0 50%);
	}

	/* Danger's red oval, ringed in white. */
	.header.ai-level--slop .word {
		padding-inline: 0.9em;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px white;
	}

	.word {
		font-size: 0.8em;
		font-weight: 700;
		letter-spacing: 0.05em;
		line-height: 1.2;
		text-transform: uppercase;
	}
</style>
