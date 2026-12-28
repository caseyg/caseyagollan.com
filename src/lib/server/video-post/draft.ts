/**
 * Writing blocks into a draft on the drafts hub while Casey may be writing in it too. Where each
 * block went is kept as Automerge cursors, which stay on their characters however the text around
 * them changes, so the next block finds its place without knowing what was typed since.
 */
import * as Automerge from '@automerge/automerge';
import { DIVIDER } from '../../video-layout';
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

function splice(doc: Doc, start: number, remove: number, text: string, now: number): Doc {
	const body = bodyOf(doc);
	return Automerge.change(doc, { message: 'Write from the video on caseyagollan.com', time: Math.floor(now / 1000) }, (target) => {
		if (typeof target.body !== 'string') target.body = body;
		Automerge.splice(target, BODY, start, remove, text);
		target.modified = now;
	});
}

/** Puts a block after the one at `after`, or at the end of the text. Returns the document as it then is and where the block went. */
export function addBlock(doc: Doc, block: string, after: Place | undefined, now: number): { doc: Doc; place: Place } {
	const body = bodyOf(doc);
	const end = blockEnd(body, after && typeof doc.body === 'string' ? Math.min(at(doc, after.to), body.length) : body.length);
	const lead = end > 0 ? '\n\n' : '';
	const next = splice(doc, end, 0, lead + block, now);
	const start = end + lead.length;
	return { doc: next, place: mark(next, start, start + block.length) };
}

/** Puts a block before the one at `before`. */
export function addBlockBefore(doc: Doc, block: string, before: Place, now: number): { doc: Doc; place: Place } {
	const gap = bodyOf(doc).lastIndexOf('\n\n', at(doc, before.from) - 1);
	const start = gap < 0 ? 0 : gap + 2;
	const next = splice(doc, start, 0, `${block}\n\n`, now);
	return { doc: next, place: mark(next, start, start + block.length) };
}

/** Takes out a block, with the blank line before it, if it is still as it was written. */
export function removeBlock(doc: Doc, place: Place, block: string, now: number): Doc {
	if (isGone(doc, place)) return doc;
	const body = bodyOf(doc), start = at(doc, place.from), end = at(doc, place.to) + 1;
	const alone = (start === 0 || body[start - 1] === '\n') && (end === body.length || body[end] === '\n');
	if (body.slice(start, end) !== block || !alone) return doc;
	const from = body.slice(0, start).endsWith('\n\n') ? start - 2 : start;
	return splice(doc, from, end - from, '', now);
}

/** The divider right after a block, if there is one. */
export function dividerAfter(doc: Doc, place: Place): Place | undefined {
	const body = bodyOf(doc), start = blockEnd(body, at(doc, place.to)) + 2;
	return body.slice(start - 2, start + DIVIDER.length + 1).trimEnd() === `\n\n${DIVIDER}` ? mark(doc, start, start + DIVIDER.length) : undefined;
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
