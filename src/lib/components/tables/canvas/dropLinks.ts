/**
 * Dropping onto a sticky note joins to it: a picture, a block or another sticky carried over a
 * note and let go there is tied to that note by an arrow (from the note to what was dropped) and
 * set down beside it, in the same step to undo as the drag.
 */
import { getArrowBindings, type Editor, type TLArrowShape, type TLEventInfo, type TLNoteShape, type TLShape, type TLShapeId } from 'tldraw';
import { BLOCK_SHAPE } from '$lib/tables';
import { besideSpot, type Box } from '$lib/table-layout';
import { stacks } from './areaStacks';

export interface DropLinkDeps {
	/** Ties two things with an arrow. */
	connect(editor: Editor, from: TLShapeId, to: TLShapeId): void;
	/** Shows things travelling to where they now stand from where they stood. */
	glide(editor: Editor, from: Map<TLShapeId, { x: number; y: number }>): void;
	/** After a join: lets a layout that is being kept (mind map mode) set the joined things out. Answers whether it did. */
	layOut?(editor: Editor, target: TLShapeId): boolean;
}

/** What joins a sticky when dropped on it: pictures, the site's blocks, and other stickies. */
const JOINS = (shape: TLShape) => shape.type === 'note' || shape.type === 'image' || shape.type === BLOCK_SHAPE;
const short = (id: string) => id.replace(/^shape:/, '');

/**
 * The sticky note under a point, topmost first, leaving out what is being carried. A note in an
 * area that stacks what it holds takes no drops: something let go there is joining the line.
 */
export function noteAt(editor: Editor, point: { x: number; y: number }, carried: TLShapeId[] = []): TLNoteShape | undefined {
	return editor.getCurrentPageShapesSorted().findLast((shape): shape is TLNoteShape => shape.type === 'note' && !carried.includes(shape.id) && !stacks(editor.getShape(shape.parentId as TLShapeId)) && !!editor.getShapePageBounds(shape)?.containsPoint(point));
}

/** Whether an arrow already runs between two things, either way. */
function joined(editor: Editor, a: TLShapeId, b: TLShapeId): boolean {
	return editor.getBindingsToShape(a, 'arrow').some((binding) => {
		const arrow = editor.getShape(binding.fromId);
		const ends = arrow?.type === 'arrow' ? getArrowBindings(editor, arrow as TLArrowShape) : undefined;
		return (ends?.start?.toId === a && ends.end?.toId === b) || (ends?.start?.toId === b && ends.end?.toId === a);
	});
}

/**
 * Things already on the table, lying on a note, joined to it: an arrow from the note to each (unless
 * one runs between them already) and the things moved, together, to the nearest clear place beside it.
 */
export function joinToNote(editor: Editor, ids: TLShapeId[], noteId: TLShapeId, deps: DropLinkDeps): boolean {
	const note = editor.getShape(noteId);
	const things = ids.map((id) => editor.getShape(id)).filter((shape): shape is TLShape => !!shape && shape.id !== noteId);
	const over = note && editor.getShapePageBounds(note), all = editor.getShapesPageBounds(things.map((shape) => shape.id));
	if (!note || !over || !all || !things.length) return false;
	const from = new Map(things.map((shape) => [shape.id, { x: shape.x, y: shape.y }]));
	let moved = false;
	editor.run(() => {
		for (const shape of things) if (!joined(editor, note.id, shape.id)) deps.connect(editor, note.id, shape.id);
		if (deps.layOut?.(editor, note.id)) return;
		const taken: Box[] = editor.getCurrentPageShapes().flatMap((shape) => {
			if (from.has(shape.id) || shape.id === note.id || shape.parentId !== note.parentId || ['arrow', 'draw', 'line', 'highlight', 'frame'].includes(shape.type)) return [];
			const bounds = editor.getShapePageBounds(shape);
			return bounds ? [{ id: short(shape.id), x: bounds.x, y: bounds.y, w: bounds.w, h: bounds.h }] : [];
		});
		const spot = besideSpot(taken, { x: all.x, y: all.y, w: all.w, h: all.h }, { x: over.x, y: over.y, w: over.w, h: over.h });
		const by = { x: spot.x - all.x, y: spot.y - all.y };
		if (!by.x && !by.y) return;
		// (The things share the note's parent or the page; a drag keeps their rotation, so page distances serve.)
		editor.updateShapes(things.map((shape) => ({ id: shape.id, type: shape.type, x: shape.x + by.x, y: shape.y + by.y })));
		moved = true;
	});
	if (moved) deps.glide(editor, from);
	return true;
}

/** Joins what is dragged onto a sticky note to it; while it is carried over one, that note is outlined. */
export function installDropLinks(editor: Editor, deps: DropLinkDeps): () => void {
	let carried: TLShapeId[] = [], target: TLShapeId | undefined;
	const clear = () => {
		if (target) editor.setHintingShapes([]);
		carried = [];
		target = undefined;
	};
	const onEvent = (info: TLEventInfo) => {
		if (info.type === 'pointer' && info.name === 'pointer_move') {
			const moving = editor.isIn('select.translating') ? editor.getSelectedShapes() : [];
			if (!moving.length || !moving.every(JOINS)) return clear();
			carried = moving.map((shape) => shape.id);
			const over = noteAt(editor, editor.inputs.getCurrentPagePoint(), carried)?.id;
			if (over !== target) editor.setHintingShapes(over ? [over] : []);
			target = over;
		} else if (info.type === 'pointer' && info.name === 'pointer_up') {
			const ids = carried, onto = target;
			clear();
			if (ids.length && onto) joinToNote(editor, ids, onto, deps);
		} else if (info.type === 'misc' && (info.name === 'cancel' || info.name === 'interrupt')) clear();
	};
	editor.on('event', onEvent);
	return () => { editor.off('event', onEvent); clear(); };
}
