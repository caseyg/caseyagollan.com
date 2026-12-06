<script lang="ts">
	import type { Snippet } from 'svelte';
	import { SIGN_COLORS, signInk, type Sign } from '$lib/ai-signs';

	/**
	 * A label drawn as a classic safety sign: a header (words on a plate, set in a frame of
	 * another colour; the plate square, a lozenge or an oval) and, with children, a body for
	 * what the sign says, under the header or beside it.
	 */
	interface Props {
		sign: Sign;
		/** Where the body goes; no body is drawn without children. */
		layout?: 'beside' | 'below';
		children?: Snippet;
		[key: string]: unknown;
	}

	let { sign, layout = 'beside', children, ...rest }: Props = $props();
</script>

<span
	class="sign-label sign-label--{sign.shape}"
	class:below={children && layout === 'below'}
	class:bodied={!!children}
	style:--frame={SIGN_COLORS[sign.frame]}
	style:--plate={SIGN_COLORS[sign.plate]}
	style:--letters={SIGN_COLORS[sign.letters]}
	style:--body={SIGN_COLORS[sign.body]}
	style:--body-ink={SIGN_COLORS[signInk(sign.body)]}
	{...rest}
>
	<span class="head"><span class="plate">{sign.word}</span></span>
	{#if children}<span class="body">{@render children()}</span>{/if}
</span>

<style>
	.sign-label {
		display: inline-flex;
		align-items: stretch;
		overflow: hidden;
		border-radius: 2px;
		vertical-align: baseline;
	}

	.bodied {
		background: var(--body);
		color: var(--body-ink);
	}

	.below {
		flex-direction: column;
	}

	.head {
		display: flex;
		align-items: center;
		padding: 0.14em;
		background: var(--frame);
	}

	.plate {
		flex: 1;
		padding: 0.12em 0.6em;
		background: var(--plate);
		color: var(--letters);
		font-size: 0.8em;
		font-weight: 700;
		letter-spacing: 0.05em;
		line-height: 1.2;
		text-align: center;
		text-transform: uppercase;
		white-space: nowrap;
	}

	/* Warning's lozenge, pointed at both ends. */
	.sign-label--lozenge .plate {
		padding-inline: 0.9em;
		clip-path: polygon(0.55em 0, calc(100% - 0.55em) 0, 100% 50%, calc(100% - 0.55em) 100%, 0.55em 100%, 0 50%);
	}

	/* Danger's oval, ringed in white. */
	.sign-label--oval .plate {
		padding-inline: 0.9em;
		border-radius: 50%;
		box-shadow: inset 0 0 0 1px white;
	}

	.body {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0.1em 0.8em;
		padding: 0.2em 0.6em;
		font-size: 0.85em;
	}
</style>
