/**
 * Writing blocks into a draft on the drafts hub while Casey may be writing in it too. Where each
 * block went is kept as Automerge cursors, which stay on their characters however the text around
 * them changes, so the next block finds its place without knowing what was typed since.
 */
import * as Automerge from '@automerge/automerge';
import type { DraftDoc } from '../publishing/drafts-hub';

export type Doc = Automerge.Doc<DraftDoc>;
/** The first and last characters of a block, as cursors. */
export interface Place { from: string; to: string }

export const bodyOf = (doc: Doc) => (doc.body === undefined || doc.body === null ? '' : String(doc.body));
export const openDraft = (bytes: Uint8Array): Doc => Automerge.load<DraftDoc>(bytes);

const BODY = ['body'] as Automerge.Prop[];
const at = (doc: Doc, cursor: string) => Automerge.getCursorPosition(doc as Automerge.Doc<unknown>, BODY, cursor);
const mark = (doc: Doc, start: number, end: number): Place => ({
	from: Automerge.getCursor(doc as Automerge.Doc<unknown>, BODY, start), to: Automerge.getCursor(doc as Automerge.Doc<unknown>, BODY, end - 1)
});

/** The end of the block the character at `position` is in, short of blank space at the end of the text. */
function blockEnd(body: string, position: number): number {
	const next = body.indexOf('\n\n', position);
	return next >= 0 ? next : Math.max(body.trimEnd().length, 0);
}

/** Whether everything between a block's first and last characters has been deleted. */
export const isGone = (doc: Doc, place: Place) => typeof doc.body !== 'string' || at(doc, place.to) <= at(doc, place.from);

/** Where the video's own line is in the text, or the end of what is already written when the video is attached to the post instead. */
export function videoPlace(doc: Doc, video: string): Place | undefined {
	if (typeof doc.body !== 'string') return undefined;
	const body = doc.body;
	const found = body.indexOf(`](${video})`);
	if (found >= 0) return mark(doc, found, found + video.length + 3);
	const end = body.trimEnd().length;
	return end ? mark(doc, end - 1, end) : undefined;
}

/** Puts a block after the one at `after`, or at the end of the text. Returns the document as it then is and where the block went. */
export function addBlock(doc: Doc, block: string, after: Place | undefined, now: number): { doc: Doc; place: Place } {
	const body = bodyOf(doc);
	const end = blockEnd(body, after && typeof doc.body === 'string' ? Math.min(at(doc, after.to), body.length) : body.length);
	const lead = end > 0 ? '\n\n' : '';
	const next = Automerge.change(doc, { message: 'Write from the video on caseyagollan.com', time: Math.floor(now / 1000) }, (target) => {
		if (typeof target.body !== 'string') target.body = body;
		Automerge.splice(target, BODY, end, 0, lead + block);
		target.modified = now;
	});
	const start = end + lead.length;
	return { doc: next, place: mark(next, start, start + block.length) };
}

/** The line of the draft that holds `text`, for a write that may have gone through before it could be noted down. */
export function findLine(doc: Doc, text: string): Place | undefined {
	if (typeof doc.body !== 'string') return undefined;
	const found = doc.body.indexOf(text);
	if (found < 0) return undefined;
	const end = doc.body.indexOf('\n', found);
	return mark(doc, doc.body.lastIndexOf('\n', found) + 1, end < 0 ? doc.body.length : end);
}

export const changesSince = (next: Doc, before: Doc) => Automerge.saveSince(next, Automerge.getHeads(before));
