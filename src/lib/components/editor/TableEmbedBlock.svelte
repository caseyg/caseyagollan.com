<script lang="ts">
	import { onMount } from 'svelte';
	import { mergeRegister } from '@lexical/utils';
	import { $createNodeSelection as createNodeSelection, $getNodeByKey as getNodeByKey, $getSelection as getSelection, $isNodeSelection as isNodeSelection, $setSelection as setSelection, CLICK_COMMAND, COMMAND_PRIORITY_LOW, KEY_BACKSPACE_COMMAND, KEY_DELETE_COMMAND, type NodeKey } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import EditableEmbed from './EditableEmbed.svelte';

	/** The rich editor's view of a TableEmbedNode: selected with a click, removed with the keyboard or its control. */
	let { nodeKey, table }: { nodeKey: NodeKey; table: string } = $props();

	const editor = getEditor();
	let selected = $state(false);

	function select() {
		editor.update(() => {
			const selection = createNodeSelection();
			selection.add(nodeKey);
			setSelection(selection);
		});
	}

	function remove() {
		editor.update(() => {
			const node = getNodeByKey(nodeKey);
			if (!node) return;
			const next = node.getNextSibling() ?? node.getPreviousSibling();
			node.remove();
			next?.selectStart();
		});
	}

	onMount(() => {
		const read = () => editor.getEditorState().read(() => getNodeByKey(nodeKey)?.isSelected() ?? false);
		const removeSelected = (event: KeyboardEvent) => {
			const selection = editor.getEditorState().read(() => getSelection());
			if (!read() || !isNodeSelection(selection)) return false;
			event.preventDefault();
			remove();
			return true;
		};
		selected = read();
		return mergeRegister(
			editor.registerUpdateListener(() => { selected = read(); }),
			// Select on the editor's own click, so it does not move the selection back into the text.
			editor.registerCommand(CLICK_COMMAND, event => {
				const target = event.target instanceof Element ? event.target.closest('.cover, .controls') : null;
				if (!target || !editor.getElementByKey(nodeKey)?.contains(target)) return false;
				if (target.matches('.cover')) event.preventDefault();
				select();
				return true;
			}, COMMAND_PRIORITY_LOW),
			editor.registerCommand(KEY_BACKSPACE_COMMAND, removeSelected, COMMAND_PRIORITY_LOW),
			editor.registerCommand(KEY_DELETE_COMMAND, removeSelected, COMMAND_PRIORITY_LOW)
		);
	});
</script>

<EditableEmbed {table} {selected} onselect={select} onremove={remove} />
