import type { ImageSize } from '$lib/image-size';
import type { AwaitedPicture } from '$lib/video-post';

/** The pictures on their way into the text from a video, as the editor holds room for them. */
export interface Awaiting {
	/** The video they are taken from, whose moments their captions link to. */
	video: string;
	shape: ImageSize;
	list: AwaitedPicture[];
	/** Each goes beside its paragraph, so before it in the text, instead of under it. */
	beside?: boolean;
	/** Paragraphs are still being written, and each gets a picture. */
	writing: boolean;
}

/** A block of the text: its words, or for a picture the Markdown it is written as. */
export interface HeldBlock { key: string; text: string; figure?: string }
/** The blocks with a picture's room under them, and the moment each is for: null for a paragraph so new that the job hasn't been asked about it yet. */
export type Held = Map<string, number | null>;

/**
 * Which blocks have a picture's room under them. A room once made stays with its paragraph however
 * that is edited, until its picture is there or the job says there will be none.
 */
export function heldRooms(blocks: HeldBlock[], awaiting: Awaiting | undefined, held: Held): Held {
	const rooms: Held = new Map();
	if (!awaiting) return rooms;
	const { video, list } = awaiting;
	const pictureOf = (at: number) => blocks.find(block => block.figure?.includes(`"${video}#t=${Math.floor(at)}"`));
	const spoken = new Set<string>();
	let before = blocks.find(block => block.figure?.includes(`](${video})`)) ?? blocks.findLast(block => block.text.trim());
	let silent = false;
	for (const picture of list) {
		const there = pictureOf(picture.at);
		const own = blocks.find(block => held.get(block.key) === picture.at)
			?? (picture.after ? blocks.find(block => !block.figure && !spoken.has(block.key) && block.text.replace(/\s+/g, ' ').trim().startsWith(picture.after)) : undefined);
		if (own) spoken.add(own.key);
		if (there) { before = there; continue; }
		if (picture.after) {
			// Put in already, but not here yet: its room stays until it is.
			if (own && (picture.state === 'waiting' || (picture.state === 'added' && held.has(own.key)))) rooms.set(own.key, picture.at);
		} else if (picture.state === 'waiting' && !silent && before) {
			// With nothing said there is no paragraph to go by: the next picture follows the last.
			silent = true;
			rooms.set(before.key, picture.at);
		}
	}
	for (const [index, block] of blocks.entries()) {
		if (held.get(block.key) === null && !spoken.has(block.key) && !blocks[awaiting.beside ? index - 1 : index + 1]?.figure?.includes(`"${video}#t=`)) rooms.set(block.key, null);
	}
	return rooms;
}
