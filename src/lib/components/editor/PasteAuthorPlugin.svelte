<script lang="ts">
	import { onMount } from 'svelte';
	import { $getRoot as getRoot, $getSelection as getSelection, $isRangeSelection as isRangeSelection, COMMAND_PRIORITY_CRITICAL, PASTE_COMMAND } from 'lexical';
	import { CodeNode, getEditor } from 'svelte-lexical';
	import AuthorAsk from '$lib/components/composer/AuthorAsk.svelte';
	import { asksAuthor } from '$lib/paste-author';
	import { $caretAt as caretAt, $selectPlaces as selectPlaces, $selectedPlaces as selectedPlaces, $setAi as setAi } from './ai-node';

	/**
	 * Asks who wrote what was just pasted, and marks it when an AI did. The words are selected while
	 * it is asked, and the caret goes back to their end.
	 */
	interface Props {
		/** Whether the post's AI attribution was written by hand. */
		stated?: boolean;
		/** Words were marked, and a hand-written attribution should take them in. */
		onmark?: () => void;
	}
	let { stated = false, onmark }: Props = $props();

	const editor = getEditor();
	let open = $state(false);
	let anchor = $state<{ x: number; y: number } | null>(null);
	/** The pasted words, as a place in the post's text and what was there. */
	let pasted: { start: number; end: number; text: string } | null = null;
	const textAt = (start: number, end: number) => getRoot().getAllTextNodes().map(node => node.getTextContent()).join('').slice(start, end);

	onMount(() => editor.registerCommand(PASTE_COMMAND, event => {
		if (!('clipboardData' in event) || !asksAuthor(event.clipboardData)) return false;
		const from = selectedPlaces()?.start;
		const selection = getSelection();
		if (from === undefined || !isRangeSelection(selection)) return false;
		for (let node: import('lexical').LexicalNode | null = selection.anchor.getNode(); node; node = node.getParent()) if (node instanceof CodeNode) return false;
		// Asked once the paste is in, however it went in.
		setTimeout(() => ask(from));
		return false;
	}, COMMAND_PRIORITY_CRITICAL));

	function ask(start: number) {
		editor.update(() => {
			const end = selectedPlaces()?.end ?? start;
			pasted = end > start ? { start, end, text: textAt(start, end) } : null;
			if (pasted && !selectPlaces(start, end)) pasted = null;
		}, { discrete: true });
		const range = window.getSelection();
		if (!pasted || !range?.rangeCount) return;
		const boxes = range.getRangeAt(0).getClientRects();
		const last = boxes[boxes.length - 1];
		if (!last) return;
		anchor = { x: last.left, y: last.bottom };
		open = true;
	}

	function answer(by: string | null, update: boolean) {
		const words = pasted;
		pasted = null;
		if (!words) return;
		let marked = false;
		editor.update(() => {
			// Changed meanwhile, by another device writing the same draft: nothing is marked by guess.
			if (textAt(words.start, words.end) !== words.text) return;
			if (by !== null && selectPlaces(words.start, words.end)) marked = setAi(by);
			caretAt(words.end);
		}, { discrete: true });
		editor.getRootElement()?.focus({ preventScroll: true });
		if (marked && update) onmark?.();
	}
</script>

<AuthorAsk bind:open {anchor} {stated} onanswer={answer} />
