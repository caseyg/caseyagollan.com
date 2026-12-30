/**
 * Pictures dropped or pasted into a post's text, as GitHub's comment box takes them: a line saying
 * the picture is on its way goes in where the cursor or the drop is, and becomes the Markdown image
 * once the upload answers. The same line stands in for the picture in the rich editor's Markdown.
 */
import { serializeImage } from './markdown-figure';
import { fileSize, MAX_LARGE_VIDEO_BYTES, MAX_MEDIA_BYTES, PIECE_BYTES } from './media-limits';
import { refusal, sendInPieces, wasStopped, type WatchSending } from './media-pieces';
import { pastedAddress } from './outline-edit';
import { webVideo } from './video-remux';
import { rememberUpload } from './video-trim';

export { pastedAddress };

const IMAGE_TYPES = /^image\/(jpeg|png|gif|webp|avif)$/;
const VIDEO_TYPES = /^video\/(mp4|quicktime|webm)$/;

/** Whether a file is a video the site's media takes. */
export const isVideoFile = (file: File) => VIDEO_TYPES.test(file.type);

/** The picture files a drop or a paste carries, and with `videos` its video files too. */
export function imageFiles(transfer: DataTransfer | null | undefined, { videos = false } = {}): File[] {
	if (!transfer) return [];
	const files = Array.from(transfer.files ?? []);
	return files.filter(file => IMAGE_TYPES.test(file.type) || (videos && isVideoFile(file)));
}

/** The picture and video files a drop or a paste carries, for a post's text. */
export const mediaFiles = (transfer: DataTransfer | null | undefined) => imageFiles(transfer, { videos: true });

/** Whether a drag over the page is carrying files, which is all that can be known before the drop. */
export const carriesFiles = (transfer: DataTransfer | null | undefined) => !!transfer && Array.from(transfer.types ?? []).includes('Files');

/** A file's name without its ending, as the picture's first alt text. */
export function altFromName(name: string): string {
	return name.replace(/\.[a-z0-9]+$/i, '').replace(/[\[\]\\]/g, ' ').replace(/\s+/g, ' ').trim();
}

/** The line that stands in while a file uploads. One that `text` already holds gets a number, so each can be found again. */
export function uploadingMark(name: string, text = ''): string {
	const label = altFromName(name) || 'image';
	let mark = `![Uploading ${label}…]()`;
	for (let count = 2; text.includes(mark); count++) mark = `![Uploading ${label} ${count}…]()`;
	return mark;
}

/**
 * Puts `block` into `text` at `at` as a paragraph of its own: a blank line is added on a side that
 * has words against it, and none where the text starts, ends or already has one. `cursor` is the
 * place after the block, where writing carries on.
 */
export function insertBlock(text: string, at: number, block: string): { text: string; cursor: number } {
	const place = Math.max(0, Math.min(at, text.length));
	const before = text.slice(0, place), after = text.slice(place);
	const lead = !before || before.endsWith('\n\n') ? '' : before.endsWith('\n') ? '\n' : '\n\n';
	const tail = !after ? '' : after.startsWith('\n\n') ? '' : after.startsWith('\n') ? '\n' : '\n\n';
	const start = before + lead + block;
	// With text after it, the cursor waits on the far side of the gap.
	return { text: start + tail + after, cursor: start.length + (after ? Math.min(2, tail.length + (after.match(/^\n*/)?.[0].length ?? 0)) : 0) };
}

/** Swaps the stand-in line for what the upload gave, or takes the line out (with the gap it made) when it gave nothing. */
export function settleMark(text: string, mark: string, replacement: string): string {
	const at = text.indexOf(mark);
	if (at < 0) return text;
	if (replacement) return text.slice(0, at) + replacement + text.slice(at + mark.length);
	const before = text.slice(0, at).replace(/\n+$/, ''), after = text.slice(at + mark.length).replace(/^\n+/, '');
	return before && after ? `${before}\n\n${after}` : before + after;
}

export const imageMarkdown = (src: string, name: string) => serializeImage({ src, alt: altFromName(name) });

/** Sends a file to the site's media and answers with its address. */
export type Upload = (file: File) => Promise<string>;

/**
 * The composer's and the post editor's upload: the owner's session and the page's CSRF word. A video
 * goes as the file alone, which the site streams to storage, and in pieces when it is larger than
 * one, with `watch` told how far it has got; a phone's .mov is first repackaged as an MP4 that starts
 * playing at once, with the same video and sound.
 */
export function mediaUpload(csrf: string, fetcher: typeof fetch = fetch, watch?: WatchSending): Upload {
	return async chosen => {
		const video = isVideoFile(chosen);
		const most = video ? MAX_LARGE_VIDEO_BYTES : MAX_MEDIA_BYTES;
		if (chosen.size > most) throw new Error(`This file is ${fileSize(chosen.size)}. ${video ? 'Videos' : 'Pictures and recordings'} can be up to ${fileSize(most)}.`);
		const file = video ? await webVideo(chosen) : chosen;
		if (video && file.size > PIECE_BYTES) {
			const location = await sendInPieces(file, { csrf, fetcher, watch });
			rememberUpload(location, file);
			return location;
		}
		const body = video ? file : new FormData();
		if (body instanceof FormData) body.append('file', file);
		const headers: Record<string, string> = { 'x-csrf-token': csrf };
		if (video) headers['Content-Type'] = file.type;
		// No slash at the end: that address redirects, and the file would be sent twice.
		const response = await fetcher('/new/media', { method: 'POST', body, credentials: 'same-origin', headers });
		const location = response.headers.get('Location');
		if (!response.ok || !location) throw new Error(await refusal(response));
		if (video) rememberUpload(location, file);
		return location;
	};
}

/** What to say about an upload that didn't arrive: nothing when it was stopped on purpose. */
export const uploadFailure = (file: File, cause: unknown) => wasStopped(cause) ? '' : `${file.name}: ${cause instanceof Error ? cause.message : 'The upload failed.'}`;

/** The end of the line `at` is in: a picture dropped on a line goes under it, and never into the middle of a word. */
export function lineEnd(text: string, at: number): number {
	const end = text.indexOf('\n', Math.max(0, at));
	return end < 0 ? text.length : end;
}

/** Where in a text field a point on the screen falls, where the browser can say; otherwise where its cursor is. */
export function fieldOffsetAt(field: HTMLTextAreaElement, x: number, y: number): number {
	const doc = field.ownerDocument as Document & { caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null };
	try {
		const position = doc.caretPositionFromPoint?.(x, y);
		if (position && position.offsetNode === field) return position.offset;
	} catch { /* Fall back to the cursor. */ }
	return field.selectionStart ?? field.value.length;
}

/**
 * An address pasted over selected words links them: `[words](address)`. Nothing comes back, and the
 * paste goes ahead as usual, when what was pasted isn't one web address, nothing is selected, the
 * selection runs over a line break, or the selection is itself an address (pasted over to replace it).
 */
export function pastedLink(pasted: string, selected: string): string | null {
	const address = pastedAddress(pasted);
	if (!address || !selected.trim() || /\n/.test(selected) || pastedAddress(selected)) return null;
	const lead = selected.match(/^\s*/)?.[0] ?? '', tail = selected.match(/\s*$/)?.[0] ?? '';
	const label = selected.trim().replace(/([\[\]])/g, '\\$1');
	return `${lead}[${label}](${address.replace(/[()]/g, bracket => (bracket === '(' ? '%28' : '%29'))})${tail}`;
}
