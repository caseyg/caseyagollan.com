<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onHold } from '$lib/hold';
	import ContextMenu, { type ContextMenuItem } from './ContextMenu.svelte';

	interface Props {
		items: ContextMenuItem[];
		/** Names what was right-clicked, as the menu's heading. */
		title?: string;
		onAction: (value: string) => unknown;
		/** Off, this is only its children, with the browser's own menu. */
		enabled?: boolean;
		children: Snippet;
	}

	let { items, title, onAction, enabled = true, children }: Props = $props();

	let menu: ContextMenu | undefined = $state();
	// A held finger and the browser's own contextmenu can both report one press: the browser's, coming after, is dropped.
	let heldAt = 0;

	/** A link keeps the browser's own menu (open in a new tab, copy the address), and so do selected words. */
	const own = (target: EventTarget | null) => target instanceof Element && !!target.closest('a[href], input, textarea, [contenteditable]');

	function contextmenu(event: MouseEvent) {
		if (!enabled || own(event.target)) return;
		if (Date.now() - heldAt < 1000) return event.preventDefault();
		if (event.button === 2 && !getSelection()?.isCollapsed) return;
		event.preventDefault();
		void menu?.openAt({ x: event.clientX, y: event.clientY });
	}

	const hold = (element: HTMLElement) => onHold(element, (point) => {
		if (!enabled || own(document.elementFromPoint(point.x, point.y))) return;
		heldAt = Date.now();
		getSelection()?.removeAllRanges();
		void menu?.openAt(point);
	});
</script>

<!--
	A part of a page with a menu of its own: a right-click, or a finger held still, anywhere on it
	opens the items where the press was. Nothing shows until then.
-->
<!-- svelte-ignore a11y_no_static_element_interactions -->
<div class="context-area" class:enabled oncontextmenu={contextmenu} use:hold>
	{@render children()}
</div>
{#if enabled}<ContextMenu bind:this={menu} {items} {title} {onAction} />{/if}

<style>
	/* A held finger opens the menu, not the phone's own word picker. */
	@media (pointer: coarse) {
		.context-area.enabled {
			-webkit-touch-callout: none;
			-webkit-user-select: none;
			user-select: none;
		}
	}
</style>
