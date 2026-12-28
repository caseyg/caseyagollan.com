<script lang="ts">
	import { onMount } from 'svelte';
	import { mergeRegister } from '@lexical/utils';
	import {
		$createParagraphNode as createParagraphNode, $getNearestNodeFromDOMNode as getNearestNodeFromDOMNode, $getNodeByKey as getNodeByKey, $getRoot as getRoot,
		$getSelection as getSelection, $insertNodes as insertNodes, $isRangeSelection as isRangeSelection,
		COMMAND_PRIORITY_HIGH, DRAGOVER_COMMAND, DROP_COMMAND, PASTE_COMMAND, type LexicalNode, type NodeKey
	} from 'lexical';
	import { getEditor } from 'svelte-lexical';
	import { altFromName, carriesFiles, imageFiles, isVideoFile, mediaFiles, uploadFailure, uploadingMark, type Upload } from '$lib/inline-image';
	import { mediaSize, rememberMediaSize } from '$lib/media-sizes';
	import { $createUploadingFigureNode as createUploadingFigureNode, $isFigureNode as isFigureNode } from './figure-node';

	/**
	 * Pictures and videos dropped on the text or pasted into it go in where they land. Each shows at once, faded,
	 * from the browser's own copy, and is written as a line saying it is uploading until the site's
	 * media answers with its address; then it is a Markdown image.
	 */
	interface Props {
		upload?: Upload;
		/** Takes the pictures instead, where the post holds its pictures outside its text. */
		attach?: (files: File[]) => void;
		uploading?: number;
		onerror?: (message: string) => void;
	}
	let { upload, attach, uploading = $bindable(0), onerror }: Props = $props();

	const editor = getEditor();
	const takes = () => !!upload || !!attach;

	/** The block of the text under a point on the screen, and whether the point is in its upper half. */
	function blockAt(x: number, y: number): { node: LexicalNode; above: boolean } | undefined {
		const root = editor.getRootElement();
		let element = document.elementFromPoint(x, y);
		if (!root || !element || !root.contains(element) || element === root) return undefined;
		while (element.parentElement && element.parentElement !== root) element = element.parentElement;
		const node = getNearestNodeFromDOMNode(element)?.getTopLevelElement() ?? getNearestNodeFromDOMNode(element);
		if (!node) return undefined;
		const box = element.getBoundingClientRect();
		return { node, above: y < box.top + box.height / 2 };
	}

	/** Puts pictures in at a point on the screen (a drop), or where the cursor is. */
	export function insertFiles(files: File[], point?: { x: number; y: number }) {
		if (!files.length) return;
		if (attach || !upload) { attach?.(files); return; }
		const send = upload;
		onerror?.('');
		const waiting: { file: File; key: NodeKey; preview: string }[] = [];
		editor.update(() => {
			// Each picture's line in the Markdown is its own, so its upload can be told from another's.
			let taken = getRoot().getChildren().filter(isFigureNode).map(node => node.toMarkdown()).join('\n');
			const nodes = files.map(file => {
				const preview = URL.createObjectURL(file);
				const mark = uploadingMark(file.name, taken);
				taken += `\n${mark}`;
				const node = createUploadingFigureNode({ src: preview, alt: altFromName(file.name), caption: '', align: 'full', ...(isVideoFile(file) ? { video: true } : {}) }, mark);
				waiting.push({ file, key: node.getKey(), preview });
				return node;
			});
			const target = point ? blockAt(point.x, point.y) : undefined;
			if (target) {
				let last = target.node;
				if (target.above) { last = nodes[0]; target.node.insertBefore(nodes[0]); nodes.slice(1).forEach(node => { last.insertAfter(node); last = node; }); }
				else nodes.forEach(node => { last.insertAfter(node); last = node; });
			} else if (!point && isRangeSelection(getSelection())) insertNodes(nodes);
			else getRoot().append(...nodes);
			// Writing carries on under the last picture.
			const last = nodes[nodes.length - 1];
			const next = last.getNextSibling() ?? (() => { const paragraph = createParagraphNode(); last.insertAfter(paragraph); return paragraph; })();
			next.selectStart();
			// Started from in here: inside a drop or a paste the editor runs this after the command, not at once.
			uploading += waiting.length;
			for (const { file, key, preview } of waiting) {
				void send(file).then(src => {
					// The picture on the site is the one shown here, so it keeps its room while it loads.
					const size = mediaSize(preview);
					if (size) rememberMediaSize(src, size);
					editor.update(() => { const node = getNodeByKey(key); if (isFigureNode(node)) node.settle(src); });
				}, cause => {
					onerror?.(uploadFailure(file, cause));
					editor.update(() => { getNodeByKey(key)?.remove(); });
				}).finally(() => { uploading--; URL.revokeObjectURL(preview); });
			}
		});
	}

	onMount(() => {
		let root: HTMLElement | null = null;
		const leave = () => root?.classList.remove('md-dropping');
		return mergeRegister(
			editor.registerRootListener((next, previous) => {
				previous?.removeEventListener('dragleave', leave);
				next?.addEventListener('dragleave', leave);
				root = next;
			}),
			editor.registerCommand(DRAGOVER_COMMAND, event => {
				if (!takes() || !carriesFiles(event.dataTransfer)) return false;
				event.preventDefault();
				root?.classList.add('md-dropping');
				return true;
			}, COMMAND_PRIORITY_HIGH),
			editor.registerCommand(DROP_COMMAND, event => {
				leave();
				const files = (attach ? imageFiles : mediaFiles)(event.dataTransfer);
				if (!takes() || !files.length) return false;
				event.preventDefault();
				insertFiles(files, { x: event.clientX, y: event.clientY });
				return true;
			}, COMMAND_PRIORITY_HIGH),
			editor.registerCommand(PASTE_COMMAND, event => {
				if (!('clipboardData' in event)) return false;
				const files = (attach ? imageFiles : mediaFiles)(event.clipboardData);
				// Copied words that come with a picture of themselves are pasted as words.
				if (!takes() || !files.length || event.clipboardData?.getData('text/plain')) return false;
				event.preventDefault();
				insertFiles(files);
				return true;
			}, COMMAND_PRIORITY_HIGH)
		);
	});
</script>
