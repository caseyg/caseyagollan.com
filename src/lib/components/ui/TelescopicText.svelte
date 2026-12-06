<script lang="ts">
	import { tick } from 'svelte';
	import { editTelescope, hasMarkup, parseInline, parseTelescope, type TelescopeNode } from '$lib/telescope';

	interface Props {
		/** The text as a Markdown bulleted list: a line with lines nested under it unfolds into them. See `$lib/telescope`. */
		source: string;
		/** Shows every fold already unfolded, to read the whole text at once. */
		unfolded?: boolean;
		/**
		 * Lets the words be written over where they stand: every line is a text box, and a fold
		 * opens and closes by the small button after it instead of by its words.
		 */
		editable?: boolean;
		/** With `editable`: the whole list as it is after a change. */
		onchange?: (source: string) => void;
		/** Where a link opens on this site instead, when its page is here too (a cag.wiki page in the wiki browser). */
		localHref?: (href: string) => string | null | undefined;
		class?: string;
	}

	let { source, unfolded = false, editable = false, onchange, localHref, class: className = '' }: Props = $props();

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

	/** The picture under the pointer, shown large beside it. */
	let zoom = $state<{ src: string; alt: string; style: string } | null>(null);

	/** Sets the large view beside the pointer, on whichever side has the room; across the window on a narrow one. */
	function point(event: PointerEvent, src: string, alt: string) {
		const { clientX: x, clientY: y } = event;
		const gap = 16;
		const wide = innerWidth >= 640;
		const right = x < innerWidth / 2;
		const below = y < innerHeight / 2;
		const across = wide ? `${right ? `left: ${x + gap}px` : `right: ${innerWidth - x + gap}px`}; max-width: ${Math.min(576, (right ? innerWidth - x : x) - 2 * gap)}px` : `left: 50%; translate: -50% 0; max-width: ${innerWidth - gap}px`;
		const down = `${below ? `top: ${y + gap}px` : `bottom: ${innerHeight - y + gap}px`}; max-height: ${Math.max(96, (below ? innerHeight - y : y) - 2 * gap)}px`;
		zoom = { src, alt, style: `${across}; ${down}` };
		zoomed = event.currentTarget as Element;
	}

	/** The picture the large view belongs to. A picture taken off the page gets no pointerleave. */
	let zoomed: Element | null = null;

	/** Closes the large view once its picture is gone, as when a press unfolds the words holding it. */
	async function gone() {
		if (!zoom) return;
		await tick();
		if (!zoomed?.isConnected) zoom = null;
	}

	/** A finger has no hover: a touch shows the large view until the next touch anywhere else. */
	function away(event: PointerEvent) {
		if (zoom && !(event.target instanceof HTMLImageElement && event.target.closest('.telescope'))) zoom = null;
	}

	/** The line with a link or picture that is showing as written, to be edited. */
	let writing = $state<string | null>(null);
	let root = $state<HTMLElement>();

	/** Keeps a text box's words in step with the list, without touching the one being typed in. */
	function words_of(box: HTMLElement, text: string) {
		box.textContent = text;
		return {
			update(next: string) {
				if (document.activeElement !== box && box.textContent !== next) box.textContent = next;
			}
		};
	}

	function typed(event: Event, path: string) {
		const text = (event.currentTarget as HTMLElement).textContent ?? '';
		// Emptied words wait for the box to be left: the line may be about to be written again.
		if (text.trim()) onchange?.(editTelescope(source, path, text));
	}

	function left(event: FocusEvent, path: string, text: string) {
		const box = event.currentTarget as HTMLElement;
		const now = box.textContent ?? '';
		if (writing === path) writing = null;
		if (!now.trim()) onchange?.(editTelescope(source, path, ''));
		// A line that couldn't be emptied, or was tidied on the way in, shows what was kept.
		box.textContent = now.trim() ? now.replace(/\s*\n\s*/g, ' ').trim() : text;
	}

	async function write(path: string) {
		writing = path;
		await tick();
		const box = root?.querySelector<HTMLElement>(`[data-line="${path}"]`);
		if (!box) return;
		box.focus();
		getSelection()?.selectAllChildren(box);
		getSelection()?.collapseToEnd();
	}

	function boxkey(event: KeyboardEvent) {
		if (event.key === 'Enter' || event.key === 'Escape') {
			event.preventDefault();
			(event.currentTarget as HTMLElement).blur();
		}
	}

	async function toggle(event: Event, path: string, to: boolean) {
		const within = (event.currentTarget as HTMLElement).closest<HTMLElement>('.telescope');
		open[path] = to;
		await tick();
		within?.querySelector<HTMLElement>(`[data-toggle="${path}"]`)?.focus();
	}

	function onkeydown(event: KeyboardEvent, path: string) {
		if (event.key !== 'Enter' && event.key !== ' ') return;
		event.preventDefault();
		void unfold(event, path);
	}
</script>

<!--
	Telescopic text: marked words unfold, once, into longer wording that may hold more marked words.
	Rendered on the server folded, so the page reads whole before any script runs. A picture sits
	in the line as high as the words, and a large view of it follows the pointer over it (a touch
	shows it until the next touch elsewhere). Words that unfold
	are buttons to the keyboard and to assistive technology. Links and pictures are live only
	outside a fold's own words, which are a button already.
-->
{#snippet words(text: string, live: boolean)}{#each parseInline(text) as part, index (index)}{#if part.type === 'image'}<img src={part.src} alt={part.alt} loading="lazy" decoding="async" onpointerenter={(event) => point(event, part.src, part.alt)} onpointermove={(event) => point(event, part.src, part.alt)} onpointerleave={(event) => { if (event.pointerType !== 'touch') zoom = null; }} />{:else if part.type === 'link' && live}{@const href = localHref?.(part.href) ?? part.href}<a {href} rel={/^https?:/i.test(href) ? 'noopener' : undefined}>{part.text}</a>{:else}{part.text}{/if}{/each}{/snippet}

{#snippet run(list: TelescopeNode[], prefix: string)}{#each list as node, index (index)}{@const path = `${prefix}${index}`}{index ? ' ' : ''}{#if !node.children.length}{@render words(node.text, true)}{:else if unfolded || open[path]}<span class="unfolded" data-path={path}>{@render run(node.children, `${path}.`)}</span>{:else}<span class="fold" role="button" tabindex="0" aria-expanded="false" onclick={(event) => unfold(event, path)} onkeydown={(event) => onkeydown(event, path)}>{@render words(node.text, false)}</span>{/if}{/each}{/snippet}

<!--
	Editable: a line is a text box holding its words. One with a link or a picture shows them as
	visitors get them until it is pressed, then as written. Enter or Escape leaves a box.
-->
{#snippet box(node: TelescopeNode, path: string, fold: boolean)}{#if hasMarkup(node.text) && writing !== path}<span class="line" class:fold role="button" tabindex="0" aria-label="Edit: {node.text}" onclick={() => write(path)} onkeydown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); void write(path); } }}>{@render words(node.text, false)}</span>{:else}<span class="line" class:fold class:written={writing === path && hasMarkup(node.text)} contenteditable="plaintext-only" role="textbox" tabindex="0" aria-label={fold ? 'Words that unfold' : 'Words'} spellcheck="true" data-line={path} use:words_of={node.text} onfocus={() => (writing = path)} oninput={(event) => typed(event, path)} onblur={(event) => left(event, path, node.text)} onkeydown={boxkey}></span>{/if}{/snippet}

{#snippet draft(list: TelescopeNode[], prefix: string)}{#each list as node, index (index)}{@const path = `${prefix}${index}`}{index ? ' ' : ''}{#if !node.children.length}{@render box(node, path, false)}{:else if unfolded || open[path]}<span class="unfolded opened" data-path={path}>{#if !unfolded}<button type="button" class="toggle" data-toggle={path} aria-label="Fold" aria-expanded="true" onclick={(event) => toggle(event, path, false)}>−</button>{/if}{@render draft(node.children, `${path}.`)}</span>{:else}{@render box(node, path, true)}<button type="button" class="toggle" data-toggle={path} aria-label="Unfold" aria-expanded="false" onclick={(event) => toggle(event, path, true)}>+</button>{/if}{/each}{/snippet}

<svelte:window onpointerdown={away} onclick={gone} onkeyup={gone} onscroll={() => (zoom = null)} />

{#if zoom}<img class="telescope-zoom" src={zoom.src} alt="" style={zoom.style} />{/if}

{#if editable}
	<div class="telescope editable {className}" bind:this={root}>{@render draft(nodes, '')}</div>
{:else}
	<div class="telescope {className}">{@render run(nodes, '')}</div>
{/if}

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

	/* Editable: lines are text boxes, marked only when pointed at or in use. */
	.line {
		border-radius: var(--radius-sm);
		cursor: text;
		outline: none;
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
	}

	.line:not(.fold):hover,
	.line:not(.fold):focus {
		background-color: var(--surface-sunken);
	}

	.line:focus {
		box-shadow: 0 0 0 1px var(--text-primary);
	}

	.line.written {
		font-family: var(--font-mono);
		font-size: 0.7em;
		font-weight: var(--fw-regular);
	}

	.toggle {
		display: inline-flex;
		align-items: center;
		justify-content: center;
		width: 1.5em;
		height: 1.5em;
		margin: 0 0.3em;
		padding: 0;
		border: 1px solid var(--border-strong);
		border-radius: var(--radius-full);
		background: transparent;
		color: var(--text-secondary);
		font: inherit;
		font-size: 0.5em;
		font-weight: var(--fw-medium);
		line-height: 1;
		vertical-align: middle;
		cursor: pointer;
	}

	.toggle:hover {
		border-color: var(--text-primary);
		color: var(--text-primary);
	}

	/* What a fold opened into, while it can be folded back: a faint line under it shows how far it runs. */
	.opened {
		box-shadow: inset 0 -1px var(--border-strong);
		-webkit-box-decoration-break: clone;
		box-decoration-break: clone;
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

	/* A picture sits in the line at the height of its words; pointing at it shows it large. */
	.telescope img {
		display: inline-block;
		width: auto;
		height: 1.3em;
		max-width: 100%;
		border-radius: var(--radius-sm);
		vertical-align: -0.28em;
		cursor: zoom-in;
	}

	.telescope-zoom {
		position: fixed;
		z-index: 100;
		width: auto;
		height: auto;
		border-radius: var(--radius-md);
		box-shadow: 0 0.5rem 2rem rgb(0 0 0 / 0.35);
		pointer-events: none;
	}

	@media (prefers-reduced-motion: reduce) {
		.fold { transition: none; }
		.unfolded { animation: none; }
	}
</style>
