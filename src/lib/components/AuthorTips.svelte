<script lang="ts">
	import { onMount } from 'svelte';
	import { aiLabel } from '$lib/authorship';

	/**
	 * Site-wide, like WikiPreviews: says which AI wrote the words under the pointer, focus or finger
	 * (`<ai>`, in the editor too), in a small tip above them. It moves with the pointer, and stays
	 * through the gaps between one marked paragraph and the next. A tap also keeps those words
	 * sharp (`data-shown`; app.css blurs words an AI wrote until they are looked at), and a second
	 * tap lets them go soft again.
	 */
	const EDGE = 8;
	/** How long the tip outlasts the words: enough to cross the space between two paragraphs. */
	const LINGER = 250;
	let tip = $state<{ text: string; x: number; y: number; below: boolean } | null>(null);
	let shown = $state(false);
	let width = $state(0);
	let following = false;
	let dismissed: Element | null = null;
	let leaving: ReturnType<typeof setTimeout> | undefined;

	// Kept inside the window's sides.
	const left = $derived(tip ? Math.max(Math.min(tip.x, document.documentElement.clientWidth - EDGE - width / 2), EDGE + width / 2) : 0);

	const markFrom = (target: EventTarget | null) => (target instanceof Element ? target.closest('ai') : null);
	// In an editor a click places the caret, and the editor keeps the caret's run sharp itself.
	const edited = (mark: Element) => !!mark.closest('[contenteditable="true"]');

	function place(text: string, x: number, top: number, bottom: number) {
		const below = top < 44;
		tip = { text, x, y: below ? bottom : top, below };
	}
	function appear() {
		clearTimeout(leaving);
		leaving = undefined;
		shown = true;
	}
	/** Over the pointer, clear of it. */
	const follow = (text: string, event: MouseEvent) => {
		following = true;
		place(text, event.clientX, event.clientY - 14, event.clientY + 22);
	};
	/** Over the words, on the line that was touched when one was. */
	function anchor(mark: Element, x?: number, y?: number) {
		following = false;
		const boxes = [...mark.getClientRects()];
		const box = boxes.find((one) => x !== undefined && y !== undefined && x >= one.left && x <= one.right && y >= one.top && y <= one.bottom) ?? boxes[0] ?? mark.getBoundingClientRect();
		place(aiLabel(mark.getAttribute('by')), x ?? box.left + Math.min(box.width / 2, 120), box.top - 6, box.bottom + 6);
		appear();
	}
	function hide() {
		clearTimeout(leaving);
		leaving = undefined;
		shown = false;
	}

	onMount(() => {
		let touched = 0;
		const move = (event: PointerEvent) => {
			if (event.pointerType === 'touch') return;
			// Out of the way while words are being selected.
			if (event.buttons) return hide();
			const mark = markFrom(event.target);
			if (mark !== dismissed) dismissed = null;
			if (mark && !dismissed) {
				follow(aiLabel(mark.getAttribute('by')), event);
				appear();
			} else if (shown && following && tip) {
				follow(tip.text, event);
				leaving ??= setTimeout(hide, LINGER);
			} else if (shown && event.type === 'pointerover') hide();
		};
		const focus = (event: FocusEvent) => {
			const mark = markFrom(event.target);
			if (mark) anchor(mark);
			else hide();
		};
		const touch = (event: PointerEvent) => { if (event.pointerType === 'touch') touched = Date.now(); };
		const click = (event: MouseEvent) => {
			const mark = markFrom(event.target);
			// A link in the words still goes where it goes.
			if (!mark || edited(mark) || (event.target instanceof Element && event.target.closest('a, button'))) return hide();
			if (getSelection()?.toString()) return;
			const mouse = Date.now() - touched > 800;
			if (!mark.toggleAttribute('data-shown') && !mouse) return hide();
			if (mouse) { follow(aiLabel(mark.getAttribute('by')), event); appear(); }
			else anchor(mark, event.clientX, event.clientY);
		};
		const key = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || !shown) return;
			dismissed = document.querySelector('ai:hover');
			hide();
		};
		// A tip over the pointer stays with it while the page scrolls under it.
		const scroll = () => { if (!following) hide(); };
		document.addEventListener('pointerover', move);
		document.addEventListener('pointermove', move, { passive: true });
		document.documentElement.addEventListener('pointerleave', hide);
		document.addEventListener('pointerdown', touch);
		document.addEventListener('focusin', focus);
		document.addEventListener('click', click);
		document.addEventListener('keydown', key);
		window.addEventListener('scroll', scroll, { passive: true, capture: true });
		return () => {
			clearTimeout(leaving);
			document.removeEventListener('pointerover', move);
			document.removeEventListener('pointermove', move);
			document.documentElement.removeEventListener('pointerleave', hide);
			document.removeEventListener('pointerdown', touch);
			document.removeEventListener('focusin', focus);
			document.removeEventListener('click', click);
			document.removeEventListener('keydown', key);
			window.removeEventListener('scroll', scroll, { capture: true });
		};
	});
</script>

{#if tip}
	<div class="author-tip" class:below={tip.below} class:shown role="tooltip" bind:offsetWidth={width} style:left="{left}px" style:top="{tip.y}px">{tip.text}</div>
{/if}

<style>
	.author-tip {
		position: fixed;
		z-index: var(--z-menu);
		translate: -50% -100%;
		width: max-content;
		max-width: min(22rem, 80vw);
		padding: var(--space-1) var(--space-2);
		border: 1px solid var(--border);
		border-radius: var(--radius-sm);
		background: var(--bg-primary);
		color: var(--text-primary);
		font-size: var(--fs-xs);
		font-weight: var(--fw-regular);
		line-height: var(--lh-snug);
		pointer-events: none;
		visibility: hidden;
		opacity: 0;
		transition: opacity var(--duration) var(--ease), visibility var(--duration);
	}

	.shown {
		visibility: visible;
		opacity: 1;
	}

	.below {
		translate: -50% 0;
	}
</style>
