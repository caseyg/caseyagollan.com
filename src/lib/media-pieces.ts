/**
 * Sends a large video to the site's media in pieces, which storage joins (`server/publishing/media-pieces.ts`).
 * Each piece is a small request, so the file can be larger than one request may be, and a piece lost
 * to a dropped connection is sent again without the rest.
 */
import { PIECE_BYTES, pieceCount } from './media-limits';

const ENDPOINT = '/new/media/pieces';
/** Pieces on their way at once. */
const TOGETHER = 3;
/** Seconds before a piece is tried again, longer each time; after the last the upload fails. */
const WAITS = [1, 2, 4, 8, 15, 30, 30, 30];

/** A large upload under way, as the page shows it. */
export interface Sending {
	id: string;
	name: string;
	sent: number;
	size: number;
	/** The connection was lost and a piece is waiting to be sent again. */
	waiting: boolean;
	stop: () => void;
}
/** Told each time an upload gets further, and with `over` once it is finished, failed or stopped. */
export type WatchSending = (sending: Sending, over: boolean) => void;

/** Whether an upload ended because it was stopped, which is not a failure to report. */
export const wasStopped = (cause: unknown) => cause instanceof DOMException && cause.name === 'AbortError';

/** What the site said when it refused an upload, or that it failed. */
export async function refusal(response: Response): Promise<string> {
	const failure = await response.json().catch(() => ({})) as { error_description?: string; message?: string };
	return failure.error_description ?? failure.message ?? (response.status === 413 ? 'The file is too large.' : 'The upload failed.');
}

/** Waits, for longer when the device says it is offline: until it is back. */
async function pause(seconds: number, signal: AbortSignal): Promise<void> {
	const offline = typeof navigator !== 'undefined' && navigator.onLine === false && typeof window !== 'undefined';
	await new Promise<void>((resolve, reject) => {
		const timer = offline ? undefined : setTimeout(done, seconds * 1000);
		if (offline) window.addEventListener('online', done, { once: true });
		signal.addEventListener('abort', stopped, { once: true });
		function clear() {
			clearTimeout(timer);
			if (offline) window.removeEventListener('online', done);
			signal.removeEventListener('abort', stopped);
		}
		function done() { clear(); resolve(); }
		function stopped() { clear(); reject(signal.reason); }
	});
}

export interface PiecesOptions { csrf: string; fetcher?: typeof fetch; watch?: WatchSending; wait?: (seconds: number, signal: AbortSignal) => Promise<void> }

export async function sendInPieces(file: File, { csrf, fetcher = fetch, watch, wait = pause }: PiecesOptions): Promise<string> {
	const control = new AbortController();
	const { signal } = control;
	const sending: Sending = { id: crypto.randomUUID(), name: file.name, sent: 0, size: file.size, waiting: false, stop: () => control.abort(new DOMException('Stopped', 'AbortError')) };
	const tell = (over = false) => watch?.({ ...sending }, over);
	const waiting = new Set<object>();

	/** One request, sent again while the connection or the site fails; a refusal is final. */
	async function ask(method: string, query: Record<string, string>, body?: BodyInit, type?: string): Promise<Response> {
		const mine = {};
		try {
			for (let tries = 0; ; tries++) {
				signal.throwIfAborted();
				let failure: Error;
				try {
					const response = await fetcher(`${ENDPOINT}?${new URLSearchParams(query)}`, { method, body, signal, credentials: 'same-origin', headers: { 'x-csrf-token': csrf, ...(type ? { 'Content-Type': type } : {}) } });
					if (response.ok) return response;
					failure = new Error(await refusal(response));
					if (response.status < 500 && response.status !== 408 && response.status !== 429) throw Object.assign(failure, { final: true });
				} catch (cause) {
					if (signal.aborted) throw signal.reason;
					if ((cause as { final?: boolean }).final) throw cause;
					// The browser's own words for a lost connection ("Failed to fetch") say nothing to a person.
					failure = cause instanceof TypeError ? new Error('The connection was lost.') : cause as Error;
				}
				if (tries >= WAITS.length) throw failure;
				waiting.add(mine);
				sending.waiting = true;
				tell();
				await wait(WAITS[tries], signal);
			}
		} finally {
			waiting.delete(mine);
			sending.waiting = waiting.size > 0;
		}
	}

	tell();
	let upload: { key: string; upload: string } | undefined;
	try {
		upload = await (await ask('POST', { type: file.type, size: String(file.size) })).json() as { key: string; upload: string };
		const place = upload;
		const count = pieceCount(file.size);
		const etags: string[] = new Array(count);
		const sendPiece = async (index: number) => {
			const piece = file.slice(index * PIECE_BYTES, (index + 1) * PIECE_BYTES);
			const response = await ask('PUT', { ...place, size: String(file.size), piece: String(index + 1) }, piece, 'application/octet-stream');
			etags[index] = (await response.json() as { etag: string }).etag;
			sending.sent += piece.size;
			tell();
		};
		// The first goes alone: with it the site refuses a file that isn't the video it says it is.
		await sendPiece(0);
		let next = 1;
		await Promise.all(Array.from({ length: TOGETHER }, async () => { while (next < count) await sendPiece(next++); }));
		const joined = await ask('POST', { ...place, size: String(file.size) }, JSON.stringify(etags), 'application/json');
		const location = joined.headers.get('Location');
		if (!location) throw new Error('The upload failed.');
		return location;
	} catch (cause) {
		control.abort(cause);
		// Storage forgets unjoined pieces by itself after a week; this only spares it the room.
		if (upload) void fetcher(`${ENDPOINT}?${new URLSearchParams(upload)}`, { method: 'DELETE', credentials: 'same-origin', headers: { 'x-csrf-token': csrf } }).catch(() => {});
		throw cause;
	} finally { tell(true); }
}
