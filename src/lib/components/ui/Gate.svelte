<script lang="ts">
	import type { Snippet } from 'svelte';
	import Heading from './Heading.svelte';

	interface Props {
		/** What is asked, as a few words: "Sign in to post". */
		title: string;
		/** 1 when this is the page's own title; 2 under a page header that already names the page. */
		level?: 1 | 2;
		/** The way through: a button, a short form, and any error. Each takes the card's full width. */
		children: Snippet;
	}

	let { title, level = 1, children }: Props = $props();

	const id = $props.id();
</script>

<!--
	The one thing asked before a page opens, such as signing in. It has the page to itself, so it
	sits as a small card in the middle of the window rather than at the top of an empty column.
-->
<div class="gate">
	<section class="card" aria-labelledby={id}>
		<Heading {level} size="section" {id}>{title}</Heading>
		<div class="body">{@render children()}</div>
	</section>
</div>

<style>
	/*
	 * As tall as the window less the page's top padding above and the same below, so the card's
	 * middle is the window's middle. `svh` keeps it clear of a phone's browser bars; a card taller
	 * than that (a form with the keyboard up) simply scrolls with the page.
	 */
	.gate {
		--gate-inset: calc(var(--nav-lane) + var(--space-5));
		display: grid;
		place-items: center;
		min-block-size: calc(100vh - 2 * var(--gate-inset));
		min-block-size: calc(100svh - 2 * var(--gate-inset));
	}

	.card {
		display: flex;
		flex-direction: column;
		gap: var(--space-5);
		box-sizing: border-box;
		inline-size: 100%;
		max-inline-size: 22rem;
		padding: var(--space-6) var(--space-5);
		border: 1px solid var(--border);
		border-radius: var(--radius-lg);
		background: var(--surface-1);
		text-align: center;
	}

	/* Stretched, so the button is as wide as the card and easy to reach with a thumb. */
	.body {
		display: flex;
		flex-direction: column;
		align-items: stretch;
		gap: var(--space-4);
	}

	.body > :global(*) {
		margin: 0;
	}

	.body > :global(p) {
		color: var(--text-secondary, var(--text-muted));
		font-size: var(--fs-sm);
		line-height: var(--lh-normal);
		text-wrap: balance;
	}

	.body :global(.button) {
		justify-content: center;
		min-block-size: 2.75rem;
	}

	.body :global(.notice) {
		text-align: start;
	}
</style>
