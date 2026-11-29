<script lang="ts">
	import { onMount } from 'svelte';
	import { $getRoot as getRoot, $isDecoratorNode as isDecoratorNode } from 'lexical';
	import { getEditor } from 'svelte-lexical';

	/**
	 * Draws the figures and tables a post opens with. The editor only draws decorator blocks
	 * when they change, so touch each one once without adding an undo step or an edit.
	 */
	const editor = getEditor();
	onMount(() => {
		editor.update(() => {
			for (const node of getRoot().getChildren()) if (isDecoratorNode(node)) node.getWritable();
		}, { tag: 'history-merge' });
	});
</script>
