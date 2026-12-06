<script lang="ts">
	import { onMount } from 'svelte';
	import { $getSelection as getSelection, $isRangeSelection as isRangeSelection, COMMAND_PRIORITY_LOW, PASTE_COMMAND } from 'lexical';
	import { TOGGLE_LINK_COMMAND } from '@lexical/link';
	import { CodeNode } from 'svelte-lexical';
	import { pastedAddress } from '$lib/inline-image';
	import type { Transformer } from '@lexical/markdown';
	import { getEditor } from 'svelte-lexical';
	import { $pasteMarkdown as pasteMarkdown } from '$lib/markdown-editor';

	/** Pasted Markdown source becomes formatted text: lists, headings, links, emphasis, quotes and code. An address pasted over selected words links them. */
	let { transformers }: { transformers: Transformer[] } = $props();

	const editor = getEditor();
	/** An address pasted over selected words links them. Over an address, across paragraphs or in code it is pasted as usual. */
	function linkSelection(data: DataTransfer | null): boolean {
		const address = pastedAddress(data?.getData('text/plain') ?? '');
		const selection = getSelection();
		if (!address || !isRangeSelection(selection) || selection.isCollapsed()) return false;
		const words = selection.getTextContent();
		if (!words.trim() || /\n/.test(words) || pastedAddress(words)) return false;
		for (let node = selection.anchor.getNode() as import('lexical').LexicalNode | null; node; node = node.getParent()) if (node instanceof CodeNode) return false;
		editor.dispatchCommand(TOGGLE_LINK_COMMAND, address);
		return true;
	}

	onMount(() => editor.registerCommand(PASTE_COMMAND, event => {
		if ('clipboardData' in event && linkSelection(event.clipboardData)) { event.preventDefault(); return true; }
		if (!('clipboardData' in event) || !pasteMarkdown(event.clipboardData, transformers)) return false;
		event.preventDefault();
		return true;
	}, COMMAND_PRIORITY_LOW));
</script>
