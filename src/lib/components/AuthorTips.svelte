<script lang="ts">
	import { onMount } from 'svelte';
	import { aiLabel } from '$lib/authorship';

	/**
	 * Site-wide, like WikiPreviews: says which AI wrote the words under the pointer, focus or finger
	 * (`<ai>`, in the editor too), in a small tip above them. A tap also keeps those words
	 * sharp (`data-shown`; app.css blurs words an AI wrote until they are looked at), and a second
	 * tap lets them go soft again.
	 */
	const EDGE = 8;
	let tip = $state<{ text: string; x: number; y: number; below: boolean } | null>(null);
	let element = $state<HTMLElement>();
	let current: Element | null = null;

	const markFrom = (target: EventTarget | null) => (target instanceof Element ? target.closest('ai') : null);
	// In an editor a click places the caret, and the editor keeps the caret's run sharp itself.
	const edited = (mark: Element) => !!mark.closest('[contenteditable="true"]');

	function show(mark: Element, x?: number) {
		current = mark;
		// The line the pointer is on, for a run that wraps over several.
		const boxes = [...mark.getClientRects()];
		const box = (x === undefined ? undefined : boxes.find((one) => x >= one.left && x <= one.right)) ?? boxes[0] ?? mark.getBoundingClientRect();
		const below = box.top < 44;
		tip = { text: aiLabel(mark.getAttribute('by')), x: x ?? box.left + Math.min(box.width / 2, 120), y: below ? box.bottom + 6 : box.top - 6, below };
	}
	function hide() {
		current = null;
		tip = null;
	}

	// Kept inside the window's sides once its width is known.
	$effect(() => {
		if (!tip || !element) return;
		const half = element.offsetWidth / 2;
		const x = Math.min(Math.max(tip.x, EDGE + half), document.documentElement.clientWidth - EDGE - half);
		if (Math.abs(x - tip.x) > 0.5) tip.x = x;
	});

	onMount(() => {
		let touched = 0;
		const over = (event: PointerEvent) => {
			if (event.pointerType === 'touch') return;
			const mark = markFrom(event.target);
			if (mark) show(mark, event.clientX);
			else if (current) hide();
		};
		const focus = (event: FocusEvent) => {
			const mark = markFrom(event.target);
			if (mark) show(mark);
			else if (current) hide();
		};
		const touch = (event: PointerEvent) => { if (event.pointerType === 'touch') touched = Date.now(); };
		const click = (event: MouseEvent) => {
			const mark = markFrom(event.target);
			// A link in the words still goes where it goes.
			if (!mark || edited(mark) || (event.target instanceof Element && event.target.closest('a, button'))) return hide();
			if (getSelection()?.toString()) return;
			if (mark.toggleAttribute('data-shown') || Date.now() - touched > 800) show(mark, event.clientX);
			else hide();
		};
		const key = (event: KeyboardEvent) => { if (event.key === 'Escape') hide(); };
		document.addEventListener('pointerover', over);
		document.addEventListener('pointerdown', touch);
		document.addEventListener('focusin', focus);
		document.addEventListener('click', click);
		document.addEventListener('keydown', key);
		window.addEventListener('scroll', hide, { passive: true, capture: true });
		return () => {
			document.removeEventListener('pointerover', over);
			document.removeEventListener('pointerdown', touch);
			document.removeEventListener('focusin', focus);
			document.removeEventListener('click', click);
			document.removeEventListener('keydown', key);
			window.removeEventListener('scroll', hide, { capture: true });
		};
	});
</script>

{#if tip}
	<div class="author-tip" class:below={tip.below} role="tooltip" bind:this={element} style:left="{tip.x}px" style:top="{tip.y}px">{tip.text}</div>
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
	}

	.below {
		translate: -50% 0;
	}
</style>
