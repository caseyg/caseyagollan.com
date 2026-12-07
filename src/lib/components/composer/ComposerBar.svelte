<script lang="ts">
	import type { Snippet } from 'svelte';
	import Button from '../ui/Button.svelte';
	import Icon, { type IconName } from '../ui/Icon.svelte';

	interface Props {
		/** Where the close button leads, and what it is called. */
		close?: { href: string; label: string };
		/** The page's name, such as “Edit article”. */
		title?: string;
		/** Drawn before the title. */
		icon?: IconName;
		/** In place of a title: the post-type menu. */
		children?: Snippet;
		/** Round icon buttons and menus: the hill chart, drafts, More. */
		tools?: Snippet;
		/** The buttons that save, the main one last: Save draft, Publish. */
		actions?: Snippet;
	}

	let { close, title, icon, children, tools, actions }: Props = $props();
</script>

<!--
	The sticky top bar of /new, the post editor and the syndicate page. Three groups: where you are
	(close, then the page's name or the post-type menu), round icon buttons, and the buttons that
	save. Every control is the same height; the close button's glyph sits on the page's left edge.
-->
<header class="composer-bar">
	<div class="lead">
		{#if close}<span class="close"><Button variant="icon" icon="close" label={close.label} href={close.href} /></span>{/if}
		{#if title}<span class="title">{#if icon}<Icon name={icon} size={18} />{/if}<span>{title}</span></span>{/if}
		{@render children?.()}
	</div>
	{#if tools}<div class="tools">{@render tools()}</div>{/if}
	{#if actions}<div class="actions">{@render actions()}</div>{/if}
</header>

<style>
	.composer-bar {
		--bar-control: 2.25rem;
		position: sticky;
		top: 0;
		z-index: 3;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--bar-control);
		margin: calc(-1 * var(--space-4)) 0 var(--space-3);
		padding: var(--space-3) 0;
		background: var(--bg-primary);
	}

	/* How tall the bar stands, for what sticks under it, such as the editor's formatting bar. */
	:global(:root:has(.composer-bar)) {
		--composer-bar-height: calc(2.25rem + 2 * var(--space-3));
	}

	.lead,
	.tools,
	.actions {
		display: flex;
		align-items: center;
	}

	.lead {
		flex: 1;
		gap: var(--space-1);
		min-width: 0;
	}

	/* The round button's glyph, not its edge, lines up with the text below. */
	.close {
		display: inline-flex;
		margin-inline-start: calc(-1 * var(--space-2));
	}

	.title {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		min-width: 0;
		padding: 0 var(--space-1);
		color: var(--text-primary);
		font-size: var(--fs-sm);
		font-weight: var(--fw-medium);
	}

	.title span {
		overflow: hidden;
		text-overflow: ellipsis;
		white-space: nowrap;
	}

	.title :global(svg) {
		flex: none;
		color: var(--text-secondary);
	}

	.tools {
		gap: var(--space-1);
	}

	.actions {
		gap: var(--space-2);
	}

	/* Popover triggers (hill chart, drafts) match the round icon buttons beside them. */
	.tools :global(.popover-trigger) {
		box-sizing: border-box;
		justify-content: center;
		min-width: var(--bar-control);
		height: var(--bar-control);
		padding: 0 var(--space-2);
	}

	/* Save draft and Publish: one height, the icon buttons' own. */
	.actions :global(.button) {
		min-height: var(--bar-control);
	}

	/*
		A phone has room for the controls and little else: the page's name loses its icon, the
		post-type menu its word (the icon and chevron still say what it is), and the groups close up.
	*/
	@media (max-width: 30rem) {
		.composer-bar { gap: var(--space-1); }
		.lead { gap: 0; }
		.tools { gap: 0; }
		.actions { gap: var(--space-1); }
		.actions :global(.button--md) { padding-inline: var(--space-3); }
		.title { padding: 0; }
		.title :global(svg) { display: none; }
		.lead :global(.select-menu-trigger--quiet) { padding-inline: var(--space-1); }
		.lead :global(.select-menu-trigger--quiet .text) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
		.tools :global(.popover-trigger) { padding: 0 var(--space-1); }
	}

	/* The narrowest phones: the icon buttons and the saving buttons give up a little width each. */
	@media (max-width: 24rem) {
		.actions :global(.button--md) { padding-inline: var(--space-2); }
		.tools :global(.button--icon),
		.tools :global(.popover-trigger) { width: auto; min-width: 2rem; }
		.tools :global(.button--icon) { width: 2rem; }
	}
</style>
