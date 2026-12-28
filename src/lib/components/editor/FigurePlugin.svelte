<script lang="ts">
	import { onMount } from 'svelte';
	import { mergeRegister } from '@lexical/utils';
	import { $getRoot as getRoot, $getSelection as getSelection, $isDecoratorNode as isDecoratorNode, $isNodeSelection as isNodeSelection, $isRangeSelection as isRangeSelection, COMMAND_PRIORITY_HIGH, KEY_ENTER_COMMAND, type LexicalNode } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { $isEmbedNode as isEmbedNode } from './embed-node';
	import { $isFigureNode as isFigureNode, $lineBelow as lineBelow } from './figure-node';

	const editor = getEditor();

	const isPicture = (node: LexicalNode | null) => isFigureNode(node) || isEmbedNode(node);

	/** The picture or player the cursor is on: one selected, or one the caret sits just after. */
	function pictureAtCursor(): LexicalNode | null {
		const selection = getSelection();
		if (isNodeSelection(selection)) {
			const nodes = selection.getNodes();
			return nodes.length === 1 && isPicture(nodes[0]) ? nodes[0] : null;
		}
		if (!isRangeSelection(selection) || !selection.isCollapsed()) return null;
		const { anchor } = selection;
		if (anchor.type !== 'element') return null;
		const before = anchor.getNode().getChildAtIndex(anchor.offset - 1);
		return isPicture(before) ? before : null;
	}

	onMount(() => {
		// Draws the figures a post opens with. The editor only draws decorator blocks
		// when they change, so touch each one once without adding an undo step or an edit.
		editor.update(() => {
			for (const node of getRoot().getChildren()) if (isDecoratorNode(node)) node.getWritable();
		}, { tag: 'history-merge' });

		// Enter on a picture starts a new line below it, as it would after a paragraph.
		return mergeRegister(
			editor.registerCommand(KEY_ENTER_COMMAND, event => {
				const picture = pictureAtCursor();
				if (!picture) return false;
				event?.preventDefault();
				lineBelow(picture);
				return true;
			}, COMMAND_PRIORITY_HIGH)
		);
	});
</script>
