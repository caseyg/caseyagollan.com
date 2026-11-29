/**
 * Choosing words to clip (`$lib/table-clipping`). A quote block or a clipping that is double-clicked
 * has its words opened for choosing: the page lays `ClipChooser` over it, with the paragraphs around
 * the words and a handle at each end of the ones chosen. Nothing of that is the canvas's or the
 * device's own text selection, which phones don't give to words on a canvas. A text block being
 * written in is different: its words are selected as text is, and the ones selected can be clipped
 * when an arrow joins the block to a page.
 */
import { atom, getArrowBindings, react, renderPlaintextFromRichText, type Editor, type TLArrowShape, type TLRichText, type TLShape, type TLShapeId } from 'tldraw';
import { BLOCK_SHAPE, type Block } from '$lib/tables';
import { canClip, clipContext, selectedPassage } from '$lib/table-clipping';
import { blockOf, type SiteBlockShape } from './SiteBlockShapeUtil';

/** Words ready to clip, with where their block is in the window: the middle of its bottom edge, and its top and left. */
export interface ClipChoice {
	text: string;
	x: number;
	y: number;
	/** The block's top edge, for when there is no room under it. */
	top: number;
	/** The block's left edge. */
	left: number;
	/** A quote or clipping opened for choosing: the paragraphs to choose from, and the words it holds now. */
	words?: { paragraphs: string[]; selected: string };
}

/** The page a shape's words are from, and the words themselves; null when it has no page to be clipped from. */
export function clipSource(editor: Editor, shape: TLShape | undefined): { block: Pick<Block, 'url' | 'title' | 'meta'>; words: string } | null {
	if (!shape) return null;
	if (editor.isShapeOfType(shape, BLOCK_SHAPE)) {
		const block = blockOf((shape as SiteBlockShape).props);
		return canClip(block) ? { block, words: block.excerpt! } : null;
	}
	const rich = (shape.props as { richText?: TLRichText }).richText;
	if (!rich) return null;
	// A text block set down from a page has an arrow from that page's block.
	for (const binding of editor.getBindingsToShape(shape.id, 'arrow')) {
		if ((binding.props as { terminal?: string }).terminal !== 'end') continue;
		const arrow = editor.getShape(binding.fromId);
		const from = arrow && editor.getShape(getArrowBindings(editor, arrow as TLArrowShape).start?.toId ?? ('' as never));
		if (!from || !editor.isShapeOfType(from, BLOCK_SHAPE)) continue;
		const block = blockOf((from as SiteBlockShape).props);
		if (block.kind === 'book' || !block.url) continue;
		return { block: { url: block.url, title: block.title }, words: renderPlaintextFromRichText(editor, rich) };
	}
	return null;
}

/** Follows the words being chosen in the shape being edited. Returns the choice to read (reactive), how the chooser reports it, and how to stop. */
export function installClipSelection(editor: Editor): { choice: () => ClipChoice | undefined; choose: (text: string) => void; stop: () => void } {
	const chosen = atom<ClipChoice | undefined>('clip choice', undefined);
	/** The block opened for choosing: the paragraphs read for it so far, and the words picked in the chooser. */
	const opened = atom<{ id: TLShapeId; paragraphs: string[]; selected: string; picked: string } | undefined>('clip words', undefined);
	const same = (a: ClipChoice | undefined, b: ClipChoice | undefined) =>
		a === b || (!!a && !!b && a.text === b.text && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1 && Math.abs(a.left - b.left) < 1 && a.words?.paragraphs === b.words?.paragraphs);
	const read = () => {
		const next = selected();
		if (!same(chosen.get(), next)) chosen.set(next);
	};
	const rootOf = (id: TLShapeId) => editor.getContainer().querySelector(`.tl-shape[data-shape-id="${id}"]`);
	const placed = (root: Element) => {
		const box = root.getBoundingClientRect();
		return { x: box.left + box.width / 2, y: box.bottom, top: box.top, left: box.left };
	};
	const selected = (): ClipChoice | undefined => {
		const id = editor.getEditingShapeId();
		const root = id && rootOf(id);
		if (!id || !root) return undefined;
		const open = opened.get();
		if (open?.id === id) return { text: open.picked, ...placed(root), words: { paragraphs: open.paragraphs, selected: open.selected } };
		const selection = editor.getContainer().ownerDocument.getSelection();
		if (!selection || selection.isCollapsed || !selection.rangeCount) return undefined;
		if (!root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return undefined;
		const source = clipSource(editor, editor.getShape(id));
		const text = source && selectedPassage(selection.toString(), source.words);
		// Offered under the block, not under the words: clear of the lines still to be read, and still while the handles are dragged.
		return text ? { text, ...placed(root) } : undefined;
	};
	const document = editor.getContainer().ownerDocument;
	document.addEventListener('selectionchange', read);
	// A quote or clipping opened: its own words at once, the paragraphs around them when its page has been read.
	const unopen = react('clip words follow the block opened', () => {
		const shape = editor.getEditingShape();
		const block = shape && editor.isShapeOfType(shape, BLOCK_SHAPE) ? blockOf((shape as SiteBlockShape).props) : null;
		if (!shape || !block || !canClip(block)) {
			if (opened.get()) opened.set(undefined);
			return;
		}
		if (opened.get()?.id === shape.id) return;
		const words = block.excerpt!;
		opened.set({ id: shape.id, paragraphs: [words], selected: words, picked: words });
		void clipContext(block).then((paragraphs) => {
			const open = opened.get();
			if (open?.id === shape.id && paragraphs.length) opened.set({ ...open, paragraphs });
		});
	});
	// The chooser follows its block as the table is moved under it, and goes when editing ends.
	const unwatch = react('clip choice follows the view', () => {
		editor.getCamera();
		editor.getEditingShapeId();
		opened.get();
		read();
	});
	return {
		choice: () => chosen.get(),
		choose: (text) => {
			const open = opened.get();
			if (open && open.picked !== text) opened.set({ ...open, picked: text });
		},
		stop: () => {
			document.removeEventListener('selectionchange', read);
			unopen();
			unwatch();
		}
	};
}
