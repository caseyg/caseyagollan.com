/**
 * Clipping a selection (`$lib/table-clipping`): while a quote's words are being selected (a quote
 * block double-clicked, or a text block being written in), the words selected and where they are on
 * the screen are kept here, so the page can offer to clip them. A quote block's words come from its
 * own page; a text block's from the block an arrow joins it to.
 */
import { atom, getArrowBindings, react, renderPlaintextFromRichText, type Editor, type TLArrowShape, type TLRichText, type TLShape } from 'tldraw';
import { BLOCK_SHAPE, type Block } from '$lib/tables';
import { canClip, selectedPassage } from '$lib/table-clipping';
import { blockOf, type SiteBlockShape } from './SiteBlockShapeUtil';

/** Words selected in a quote, ready to clip, with the place on the screen to offer it at: under the middle of their block. */
export interface ClipChoice {
	text: string;
	x: number;
	y: number;
	/** The block's top edge, for when there is no room under it. */
	top: number;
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

/** Follows the selection of words inside the shape being edited. Returns the choice to read (reactive) and how to stop. */
export function installClipSelection(editor: Editor): { choice: () => ClipChoice | undefined; stop: () => void } {
	const chosen = atom<ClipChoice | undefined>('clip choice', undefined);
	const same = (a: ClipChoice | undefined, b: ClipChoice | undefined) => a === b || (!!a && !!b && a.text === b.text && Math.abs(a.x - b.x) < 1 && Math.abs(a.y - b.y) < 1);
	const read = () => {
		const next = selected();
		if (!same(chosen.get(), next)) chosen.set(next);
	};
	const selected = (): ClipChoice | undefined => {
		const id = editor.getEditingShapeId();
		const selection = id ? editor.getContainer().ownerDocument.getSelection() : null;
		if (!id || !selection || selection.isCollapsed || !selection.rangeCount) return undefined;
		const root = editor.getContainer().querySelector(`.tl-shape[data-shape-id="${id}"]`);
		if (!root || !root.contains(selection.anchorNode) || !root.contains(selection.focusNode)) return undefined;
		const source = clipSource(editor, editor.getShape(id));
		const text = source && selectedPassage(selection.toString(), source.words);
		if (!text) return undefined;
		// Offered under the block, not under the words: clear of the lines still to be read, and still while the handles are dragged.
		const box = root.getBoundingClientRect();
		return { text, x: box.left + box.width / 2, y: box.bottom, top: box.top };
	};
	const document = editor.getContainer().ownerDocument;
	document.addEventListener('selectionchange', read);
	// The offer follows the words as the table is moved under them, and goes when editing ends.
	const unwatch = react('clip choice follows the view', () => {
		editor.getCamera();
		editor.getEditingShapeId();
		read();
	});
	return {
		choice: () => chosen.get(),
		stop: () => {
			document.removeEventListener('selectionchange', read);
			unwatch();
		}
	};
}
