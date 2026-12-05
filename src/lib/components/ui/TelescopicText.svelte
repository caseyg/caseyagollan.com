<script lang="ts">
	import { tick } from 'svelte';
	import { parseInline, parseTelescope, type TelescopeNode } from '$lib/telescope';

	interface Props {
		/** The text as a Markdown bulleted list: a line with lines nested under it unfolds into them. See `$lib/telescope`. */
		source: string;
		/** Shows every fold already unfolded, to read the whole text at once. */
		unfolded?: boolean;
		class?: string;
	}

	let { source, unfolded = false, class: className = '' }: Props = $props();

	const nodes = $derived(parseTelescope(source));
	/** Folds that have been pressed, by their place in the list ("1.0.2"). */
	let open = $state<Record<string, boolean>>({});

	async function unfold(event: Event, path: string) {
		const fold = event.currentTarget as HTMLElement;
		const within = fold.parentElement;
		open[path] = true;
		await tick();
		// The pressed words are gone: a keyboard carries on at the first fold of what they became.
		if (event instanceof KeyboardEvent) within?.querySelector<HTMLElement>(`[data-path="${path}"] .fold`)?.focus();
	}

	function onkeydown(event: KeyboardEvent, path: string) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		void unfold(event, path);
	}
</script>

<!--
	Telescopic text: marked words unfold, once, into longer wording that may hold more marked words.
	Rendered on the server folded, so the page reads whole before any script runs. Words that unfold
	are buttons to the keyboard and to assistive technology. Links and pictures are live only
	outside a fold's own words, which are a button already.
-->
{#snippet words(text: string, live: boolean)}{#each parseInline(text) as part, index (index)}{#if part.type === 'image'}<img src={part.src} alt={part.alt} loading="lazy" decoding="async" />{:else if part.type === 'link' && live}<a href={part.href} rel={/^https?:/i.test(part.href) ? 'noopener' : undefined}>{part.text}</a>{:else}{part.text}{/if}{/each}{/snippet}

{#snippet run(list: TelescopeNode[], prefix: string)}{#each list as node, index (index)}{@const path = `${prefix}${index}`}{index ? ' ' : ''}{#if !node.children.length}{@render words(node.text, true)}{:else if unfolded || open[path]}<span class="unfolded" data-path={path}>{@render run(node.children, `${path}.`)}</span>{:else}<span class="fold" role="button" tabindex="0" aria-expanded="false" onclick={(event) => unfold(event, path)} onkeydown={(event) => onkeydown(event, path)}>{@render words(node.text, false)}</span>{/if}{/each}{/snippet}

<div class="telescope {className}">{@render run(nodes, '')}</div>

<style>
	.telescope {
		color: var(--text-primary);
		overflow-wrap: break-word;
	}

	.fold {
		border-radius: var(--radius-sm);
		background-color: var(--accent);
		cursor: pointer;
		transition: background-color 0.5s ease;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
	}

	.fold:hover {
		background-color: var(--accent-hover);
	}

	.fold:focus-visible {
		outline: 2px solid var(--text-primary);
		outline-offset: 2px;
	}

	.unfolded {
		animation: unfold 0.5s ease;
	}

	@keyframes unfold {
		from { background-color: var(--accent-hover); }
		to { background-color: transparent; }
	}

	.telescope a {
		color: inherit;
		text-decoration: underline;
		text-decoration-thickness: 1px;
		text-underline-offset: 0.15em;
	}

	.telescope a:hover {
		text-decoration-thickness: 2px;
	}

	.telescope img {
		display: inline-block;
		max-width: min(100%, 24rem);
		max-height: 16rem;
		margin: var(--space-1) 0;
		border-radius: var(--radius-sm);
		vertical-align: middle;
	}

	.fold img {
		max-height: 1.2em;
		margin: 0;
		border-radius: 2px;
	}

	@media (prefers-reduced-motion: reduce) {
		.fold { transition: none; }
		.unfolded { animation: none; }
	}
</style>
