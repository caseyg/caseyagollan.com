/**
 * Large videos sent in pieces (`src/lib/media-pieces.ts` sends them): R2 keeps each and joins them,
 * so a video can be larger than the 100 MB Cloudflare lets one request be. Nothing is remembered
 * between requests but by R2: each names the upload it belongs to.
 *
 * - `POST ?type&size` starts one and answers `{ key, upload }`.
 * - `PUT ?key&upload&size&piece` stores one piece and answers its `{ etag }`.
 * - `POST ?key&upload&size` with the etags in order joins them, and answers 201 with the address.
 * - `DELETE ?key&upload` drops one that won't be finished.
 *
 * The caller has already checked that the owner is asking.
 */
import { MAX_LARGE_VIDEO_BYTES, PIECE_BYTES, fileSize, pieceCount } from '../../media-limits';
import { ProtocolError } from './auth';
import { checkedStream, keyPattern, publicOrigin, types, VIDEO_TYPES } from './media';
import type { PublishingConfig } from './micropub';

const refuse = (status: number, message: string) => new ProtocolError(status, status === 503 ? 'temporarily_unavailable' : 'invalid_request', message);
const noStore = { 'Cache-Control': 'no-store' };
const typeOf = (key: string) => [...VIDEO_TYPES].find(type => key.endsWith(`.${types[type]}`));

export function createPiecesHandler(config: PublishingConfig | undefined, bucket: R2Bucket | undefined, dependencies: { now?: () => Date; id?: () => string } = {}) {
	return async (request: Request): Promise<Response> => {
		try {
			if (!config || !bucket) throw refuse(503, 'Media uploads are unavailable.');
			const origin = publicOrigin(config);
			const query = new URL(request.url).searchParams;
			const whole = (name: string) => { const value = query.get(name) ?? ''; return /^\d{1,15}$/.test(value) ? Number(value) : 0; };
			const size = whole('size');
			if (request.method !== 'DELETE') {
				if (!size) throw refuse(400, 'Say how large the video is.');
				if (size > MAX_LARGE_VIDEO_BYTES) throw refuse(413, `Videos can be up to ${fileSize(MAX_LARGE_VIDEO_BYTES)}.`);
			}

			if (request.method === 'POST' && !query.has('upload')) {
				const type = query.get('type') ?? '';
				if (!VIDEO_TYPES.has(type)) throw refuse(415, 'Only MP4, MOV and WebM videos can be uploaded.');
				const now = dependencies.now?.() ?? new Date();
				const key = `${now.toISOString().slice(0, 7).replace('-', '/')}/${dependencies.id?.() ?? crypto.randomUUID()}.${types[type]}`;
				const { uploadId } = await bucket.createMultipartUpload(`publishing/${key}`, { httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
				return Response.json({ key, upload: uploadId }, { status: 201, headers: noStore });
			}

			const key = query.get('key') ?? '', type = typeOf(key), id = query.get('upload') ?? '';
			if (!keyPattern.test(key) || !type || !id || id.length > 2048) throw refuse(400, 'That is not an upload.');
			const upload = bucket.resumeMultipartUpload(`publishing/${key}`, id);

			if (request.method === 'PUT') {
				const piece = whole('piece'), count = pieceCount(size);
				if (!piece || piece > count) throw refuse(400, 'That is not a piece of the video.');
				const length = piece < count ? PIECE_BYTES : size - (count - 1) * PIECE_BYTES;
				if (request.headers.get('Content-Length') !== String(length)) throw refuse(400, 'The piece was not the length it should be.');
				// The first piece holds the bytes that say what kind of file this is.
				const { value, wrongLength } = await checkedStream(request, length, piece === 1 ? type : undefined);
				try { return Response.json({ etag: (await upload.uploadPart(piece, value)).etag }, { headers: noStore }); }
				catch (cause) { throw wrongLength() ?? cause; }
			}
			if (request.method === 'POST') {
				const etags: unknown = await request.json().catch(() => undefined);
				if (!Array.isArray(etags) || etags.length !== pieceCount(size) || !etags.every(etag => typeof etag === 'string' && etag.length <= 1024)) throw refuse(400, 'Some of the video is missing.');
				let joined: R2Object | null;
				try { joined = await upload.complete(etags.map((etag: string, index) => ({ partNumber: index + 1, etag }))); }
				catch (cause) {
					// Asked again because the first answer was lost: it is already joined.
					joined = await bucket.head(`publishing/${key}`);
					if (!joined) throw cause;
				}
				if (joined.size !== size) throw refuse(400, 'The video was not the length it said.');
				return new Response(null, { status: 201, headers: { ...noStore, Location: origin ? new URL(`publishing/${key}`, origin).href : new URL(`/media/${key}`, request.url).href } });
			}
			if (request.method === 'DELETE') {
				await upload.abort().catch(() => {});
				return new Response(null, { status: 204, headers: noStore });
			}
			return new Response(null, { status: 405, headers: { ...noStore, Allow: 'POST, PUT, DELETE' } });
		} catch (cause) {
			// Anything storage throws may pass, so the editor tries again; what it says stays out of the answer.
			const failure = cause instanceof ProtocolError ? cause : refuse(503, 'Storage is unavailable.');
			return Response.json({ error: failure.code, error_description: failure.message }, { status: failure.status, headers: noStore });
		}
	};
}
