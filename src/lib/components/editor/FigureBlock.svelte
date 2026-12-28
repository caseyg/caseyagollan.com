<script lang="ts">
	import { onMount } from 'svelte';
	import { mergeRegister } from '@lexical/utils';
	import { $createNodeSelection as createNodeSelection, $getNodeByKey as getNodeByKey, $getSelection as getSelection, $isNodeSelection as isNodeSelection, $setSelection as setSelection, CLICK_COMMAND, COMMAND_PRIORITY_LOW, KEY_BACKSPACE_COMMAND, KEY_DELETE_COMMAND, type NodeKey } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import type { Figure } from '$lib/markdown-figure';
	import EditableFigure from './EditableFigure.svelte';
	import { $isFigureNode as isFigureNode, $lineBelow as lineBelow, type FigureKind } from './figure-node';
	import { getCrop } from './crop';
	import { getMainImage } from './main-image';
	import { canCrop } from '$lib/picture-crop';
	import { sameImage } from '$lib/post-lead';

	/** The rich editor's view of a FigureNode: edits go back to the node, and from there to Markdown. */
	let { nodeKey, figure, kind = 'figure', uploading = false }: { nodeKey: NodeKey; figure: Figure; kind?: FigureKind; uploading?: boolean } = $props();

	const editor = getEditor();
	const mainImage = getMainImage();
	const main = $derived(sameImage(mainImage?.src, figure.src));
	const openCrop = getCrop();
	let selected = $state(false);

	const withNode = (action: (node: import('./figure-node').FigureNode) => void) =>
		editor.update(() => {
			const node = getNodeByKey(nodeKey);
			if (isFigureNode(node)) action(node);
		});

	function select() {
		editor.update(() => {
			const selection = createNodeSelection();
			selection.add(nodeKey);
			setSelection(selection);
		});
	}

	/** The cropped picture takes this one's place, words and all; as the post's main image too, if this was it. */
	const crop = () => openCrop?.(figure.src, (src, size) => {
		if (main) mainImage?.set(src);
		withNode(node => node.setFigure({ src, ...size }));
	});

	function remove() {
		withNode(node => {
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
				// The image selects the figure, and its controls keep it selected.
				const target = event.target instanceof Element ? event.target.closest('.image, .controls, .marks') : null;
				if (!target || !editor.getElementByKey(nodeKey)?.contains(target)) return false;
				// A video's own controls keep the press: it plays and is selected.
				if (target.matches('.image:not(.playable)')) event.preventDefault();
				select();
				return true;
			}, COMMAND_PRIORITY_LOW),
			editor.registerCommand(KEY_BACKSPACE_COMMAND, removeSelected, COMMAND_PRIORITY_LOW),
			editor.registerCommand(KEY_DELETE_COMMAND, removeSelected, COMMAND_PRIORITY_LOW)
		);
	});
</script>

<EditableFigure {figure} variant={kind} selected={selected && !uploading} {uploading} {main} onmain={mainImage && !uploading ? on => mainImage.set(on ? figure.src : undefined) : undefined} oncrop={openCrop && !uploading && !figure.video && canCrop(figure.src) ? crop : undefined} onremove={remove} onenter={() => { withNode(lineBelow); editor.focus(); }} onchange={changes => withNode(node => node.setFigure(changes))} />
