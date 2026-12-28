<script lang="ts">
	import { onMount } from 'svelte';
	import { COMMAND_PRIORITY_NORMAL, KEY_ENTER_COMMAND, mergeRegister, PASTE_COMMAND } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { $embedOnEnter as embedOnEnter, $pasteEmbed as pasteEmbed } from './embed-node';

	/** A YouTube or Vimeo address on a line of its own becomes its player: pasted on an empty line, or at Enter after typing it. */
	const editor = getEditor();
	onMount(() => mergeRegister(
		editor.registerCommand(PASTE_COMMAND, event => {
			if (!('clipboardData' in event) || !pasteEmbed(event.clipboardData?.getData('text/plain') ?? '')) return false;
			event.preventDefault();
			return true;
		}, COMMAND_PRIORITY_NORMAL),
		editor.registerCommand(KEY_ENTER_COMMAND, event => {
			if (event?.shiftKey || !embedOnEnter()) return false;
			event?.preventDefault();
			return true;
		}, COMMAND_PRIORITY_NORMAL)
	));
</script>
