import { mergeRegister } from '@lexical/utils';
import { $createNodeSelection, $getNodeByKey, $getSelection, $isNodeSelection, $setSelection, CLICK_COMMAND, COMMAND_PRIORITY_LOW, KEY_BACKSPACE_COMMAND, KEY_DELETE_COMMAND, type LexicalEditor, type NodeKey } from 'lexical';

/** Selects a picture or a player as a whole. */
export function selectBlock(editor: LexicalEditor, key: NodeKey): void {
	editor.update(() => {
		const selection = $createNodeSelection();
		selection.add(key);
		$setSelection(selection);
	});
}

/** How a picture or a player drawn in the text is selected by a press and removed by Backspace or Delete. */
export function registerBlock(editor: LexicalEditor, key: NodeKey, { selected, press, remove }: {
	/** Called with whether it is selected, now and whenever the text changes. */
	selected: (now: boolean) => void;
	/** Whether a press on this part of it selects it. */
	press: (event: MouseEvent, target: Element) => boolean;
	remove: () => void;
}): () => void {
	const read = () => editor.getEditorState().read(() => $getNodeByKey(key)?.isSelected() ?? false);
	const removeSelected = (event: KeyboardEvent) => {
		const selection = editor.getEditorState().read(() => $getSelection());
		if (!read() || !$isNodeSelection(selection)) return false;
		event.preventDefault();
		remove();
		return true;
	};
	selected(read());
	return mergeRegister(
		editor.registerUpdateListener(() => selected(read())),
		// Select on the editor's own click, so it does not move the selection back into the text.
		editor.registerCommand(CLICK_COMMAND, event => {
			if (!(event.target instanceof Element) || !editor.getElementByKey(key)?.contains(event.target) || !press(event, event.target)) return false;
			selectBlock(editor, key);
			return true;
		}, COMMAND_PRIORITY_LOW),
		editor.registerCommand(KEY_BACKSPACE_COMMAND, removeSelected, COMMAND_PRIORITY_LOW),
		editor.registerCommand(KEY_DELETE_COMMAND, removeSelected, COMMAND_PRIORITY_LOW)
	);
}

/** Takes a picture or a player out, leaving the caret in what is next to it. */
export function $removeBlock(key: NodeKey): void {
	const node = $getNodeByKey(key);
	if (!node) return;
	const next = node.getNextSibling() ?? node.getPreviousSibling();
	node.remove();
	next?.selectStart();
}
