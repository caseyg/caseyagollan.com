<script lang="ts">
	import { onMount } from 'svelte';
	import { $getNodeByKey as getNodeByKey, type NodeKey } from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { isVideoAddress, type Figure } from '$lib/markdown-figure';
	import EditableFigure from './EditableFigure.svelte';
	import { $isFigureNode as isFigureNode, $lineBelow as lineBelow, type FigureKind } from './figure-node';
	import { $removeBlock as removeBlock, registerBlock } from './block-selection';
	import { getCrop } from './crop';
	import { getTrim } from './trim';
	import { getMainImage } from './main-image';
	import { canCrop } from '$lib/picture-crop';
	import { sameImage } from '$lib/post-lead';

	/** The rich editor's view of a FigureNode: edits go back to the node, and from there to Markdown. */
	let { nodeKey, figure, kind = 'figure', uploading = false }: { nodeKey: NodeKey; figure: Figure; kind?: FigureKind; uploading?: boolean } = $props();

	const editor = getEditor();
	const mainImage = getMainImage();
	const main = $derived(sameImage(mainImage?.src, figure.src));
	const openCrop = getCrop();
	const trims = getTrim();
	const ontrim = $derived(!uploading && isVideoAddress(figure.src) ? trims?.(figure.src) : undefined);
	let selected = $state(false);

	const withNode = (action: (node: import('./figure-node').FigureNode) => void) =>
		editor.update(() => {
			const node = getNodeByKey(nodeKey);
			if (isFigureNode(node)) action(node);
		});

	/** The cropped picture takes this one's place, words and all; as the post's main image too, if this was it. */
	const crop = () => openCrop?.(figure.src, (src, size) => {
		if (main) mainImage?.set(src);
		withNode(node => node.setFigure({ src, ...size }));
	});

	const remove = () => editor.update(() => removeBlock(nodeKey));

	onMount(() => registerBlock(editor, nodeKey, {
		selected: now => { selected = now; },
		// The image selects the figure, and its controls keep it selected.
		press: (event, target) => {
			const part = target.closest('.image, .controls, .marks');
			// A video's own controls keep the press: it plays and is selected.
			if (part?.matches('.image:not(.playable)')) event.preventDefault();
			return !!part;
		},
		remove
	}));
</script>

<EditableFigure {figure} variant={kind} selected={selected && !uploading} {uploading} {main} onmain={mainImage && !uploading ? on => mainImage.set(on ? figure.src : undefined) : undefined} oncrop={openCrop && !uploading && !figure.video && canCrop(figure.src) ? crop : undefined} {ontrim} onremove={remove} onenter={() => { withNode(lineBelow); editor.focus(); }} onchange={changes => withNode(node => node.setFigure(changes))} />
