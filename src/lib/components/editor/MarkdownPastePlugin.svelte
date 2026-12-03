<script lang="ts">
	import { onMount } from 'svelte';
	import { COMMAND_PRIORITY_LOW, PASTE_COMMAND } from 'lexical';
	import type { Transformer } from '@lexical/markdown';
	import { getEditor } from 'svelte-lexical';
	import { $pasteMarkdown as pasteMarkdown } from '$lib/markdown-editor';

	/** Pasted Markdown source becomes formatted text: lists, headings, links, emphasis, quotes and code. */
	let { transformers }: { transformers: Transformer[] } = $props();

	const editor = getEditor();
	onMount(() => editor.registerCommand(PASTE_COMMAND, event => {
		if (!('clipboardData' in event) || !pasteMarkdown(event.clipboardData, transformers)) return false;
		event.preventDefault();
		return true;
	}, COMMAND_PRIORITY_LOW));
</script>
