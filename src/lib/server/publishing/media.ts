import { authorize, ProtocolError, type Fetcher } from './auth';
import type { PublishingConfig } from './micropub';
import { MAX_MEDIA_BYTES, MAX_VIDEO_BYTES } from '../../media-limits';

export { MAX_MEDIA_BYTES, MAX_VIDEO_BYTES };
export const VIDEO_TYPES = new Set(['video/mp4', 'video/quicktime', 'video/webm']);
const maxRequestBytes = MAX_MEDIA_BYTES + 64 * 1024;
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Expose-Headers': 'Location', 'Cache-Control': 'no-store' };
export const types: Record<string, string> = {
	'image/jpeg': 'jpg', 'image/png': 'png', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif',
	'video/mp4': 'mp4', 'video/quicktime': 'mov', 'video/webm': 'webm',
	'audio/mpeg': 'mp3', 'audio/mp4': 'm4a', 'audio/ogg': 'ogg', 'audio/wav': 'wav', 'audio/webm': 'webm', 'audio/flac': 'flac'
};
const socialKeyPattern = /^social\/[a-f0-9]{64}\.(?:png|jpg|gif|webp|mp4)$/;
export const keyPattern = /^\d{4}\/(?:0[1-9]|1[0-2])\/[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:jpg|png|gif|webp|avif|mp4|mov|webm|mp3|m4a|ogg|wav|flac)$/;
const error = (status: number, message: string) => new ProtocolError(status, status === 503 ? 'temporarily_unavailable' : 'invalid_request', message);

function matchesType(bytes: Uint8Array, type: string): boolean {
	const starts = (...magic: number[]) => magic.every((byte, index) => bytes[index] === byte);
	const text = (start: number, end: number) => String.fromCharCode(...bytes.slice(start, end));
	switch (type) {
		case 'image/jpeg': return starts(255, 216, 255);
		case 'image/png': return starts(137, 80, 78, 71, 13, 10, 26, 10);
		case 'image/gif': return ['GIF87a', 'GIF89a'].includes(text(0, 6));
		case 'image/webp': return text(0, 4) === 'RIFF' && text(8, 12) === 'WEBP';
		case 'image/avif': return text(4, 8) === 'ftyp' && /avif|avis/.test(text(8, 64));
		case 'video/mp4': case 'video/quicktime': case 'audio/mp4': return text(4, 8) === 'ftyp' && !/avif|avis/.test(text(8, 64));
		case 'video/webm': case 'audio/webm': return starts(26, 69, 223, 163);
		case 'audio/mpeg': return text(0, 3) === 'ID3' || (bytes[0] === 255 && (bytes[1] & 224) === 224);
		case 'audio/ogg': return text(0, 4) === 'OggS';
		case 'audio/wav': return text(0, 4) === 'RIFF' && text(8, 12) === 'WAVE';
		case 'audio/flac': return text(0, 4) === 'fLaC';
		default: return false;
	}
}

export async function boundedBody(request: Request): Promise<Uint8Array<ArrayBuffer>> {
	const length = request.headers.get('Content-Length');
	if (length && (!/^\d+$/.test(length) || Number(length) > maxRequestBytes)) throw error(413, 'Upload request exceeds 25 MiB plus multipart metadata');
	const reader = request.body?.getReader();
	if (!reader) throw error(400, 'Missing upload');
	const chunks: Uint8Array[] = [];
	let size = 0;
	while (true) {
		const { value, done } = await reader.read();
		if (done) break;
		size += value.byteLength;
		if (size > maxRequestBytes) { await reader.cancel(); throw error(413, 'Upload request exceeds 25 MiB plus multipart metadata'); }
		chunks.push(value);
	}
	const bytes = new Uint8Array(size);
	let offset = 0;
	for (const chunk of chunks) { bytes.set(chunk, offset); offset += chunk.byteLength; }
	return bytes;
}

export function publicOrigin(config: PublishingConfig): URL | undefined {
	if (!config.mediaBaseUrl) return;
	try {
		const origin = new URL(config.mediaBaseUrl);
		if (origin.protocol !== 'https:' || origin.username || origin.password || origin.port || origin.pathname !== '/' || origin.search || origin.hash) throw new Error();
		return origin;
	} catch { throw error(503, 'Invalid public media origin'); }
}

/** Where an upload is kept in the media bucket, from its public address; undefined for anything that isn't one of this site's uploads. */
export function uploadKey(config: Pick<PublishingConfig, 'me' | 'mediaBaseUrl'>, address: string): string | undefined {
	if (!URL.canParse(address)) return;
	const url = new URL(address);
	const at = (base: string, path: string) => (url.origin === new URL(base).origin && !url.search && !url.hash && url.pathname.startsWith(path) ? url.pathname.slice(path.length) : undefined);
	const key = (config.mediaBaseUrl ? at(config.mediaBaseUrl, '/publishing/') : undefined) ?? at(config.me, '/media/');
	return key && keyPattern.test(key) ? `publishing/${key}` : undefined;
}

/** Check one uploaded file and store it; returns its public URL. Shared by the media endpoint and multipart Micropub requests. */
export async function storeMedia(config: PublishingConfig, bucket: R2Bucket, file: File, dependencies: { now?: () => Date; id?: () => string } = {}, base = config.me): Promise<string> {
	const origin = publicOrigin(config);
	if (!file.size) throw error(400, 'File is empty');
	if (file.size > MAX_MEDIA_BYTES) throw error(413, 'File exceeds 25 MiB');
	const type = file.type.toLowerCase();
	const extension = types[type];
	if (!extension || !matchesType(new Uint8Array(await file.slice(0, 64).arrayBuffer()), type)) throw error(415, 'Unsupported or mismatched media type');
	const now = dependencies.now?.() ?? new Date();
	const key = `${now.toISOString().slice(0, 7).replace('-', '/')}/${dependencies.id?.() ?? crypto.randomUUID()}.${extension}`;
	if (!keyPattern.test(key)) throw error(503, 'Could not generate media key');
	try {
		const result = await bucket.put(`publishing/${key}`, await file.arrayBuffer(), { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
		if (!result) throw new Error('Key collision');
	} catch { throw error(503, 'Media storage unavailable; check before retrying'); }
	return origin ? new URL(`publishing/${key}`, origin).href : new URL(`/media/${key}`, base).href;
}

/** Whether a request carries one video as its whole body, rather than a multipart form. */
export const isVideoBody = (request: Request) => VIDEO_TYPES.has((request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase());

/**
 * A request's body as a stream storage can take, never held in memory whole. The body must be as long
 * as `length` says, or the stream fails and `wrongLength` answers why; its first bytes must match
 * `type`, when that is given.
 */
export async function checkedStream(request: Request, length: number, type?: string): Promise<{ value: ReadableStream<Uint8Array> | ArrayBuffer; wrongLength: () => ProtocolError | undefined }> {
	const reader = request.body?.getReader();
	if (!reader) throw error(400, 'Missing upload');
	// Read until the first bytes can be checked against the type.
	const head: Uint8Array[] = [];
	let read = 0;
	while (read < Math.min(64, length)) {
		const { value, done } = await reader.read();
		if (done) break;
		head.push(value);
		read += value.byteLength;
	}
	const first = new Uint8Array(read);
	head.reduce((offset, chunk) => { first.set(chunk, offset); return offset + chunk.byteLength; }, 0);
	if (type && !matchesType(first.slice(0, 64), type)) { await reader.cancel(); throw error(415, 'Unsupported or mismatched media type'); }
	let sent = read, mismatched = read > length;
	const body = new ReadableStream<Uint8Array>({
		start(controller) { controller.enqueue(first); },
		async pull(controller) {
			const { value, done } = await reader.read();
			if (done) {
				if (sent !== length) { mismatched = true; controller.error(new Error('Shorter than stated')); return; }
				controller.close();
				return;
			}
			sent += value.byteLength;
			if (sent > length) { mismatched = true; controller.error(new Error('Longer than stated')); await reader.cancel(); return; }
			controller.enqueue(value);
		},
		cancel: () => reader.cancel()
	});
	const wrongLength = () => mismatched ? error(400, 'The video was not the length it said') : undefined;
	if (mismatched) throw wrongLength();
	// Storage takes a stream only when its length is known; outside the Workers runtime it is read whole.
	const Fixed = (globalThis as { FixedLengthStream?: new (length: number) => TransformStream<Uint8Array, Uint8Array> }).FixedLengthStream;
	try { return { value: Fixed ? body.pipeThrough(new Fixed(length)) : await new Response(body).arrayBuffer(), wrongLength }; }
	catch (cause) { throw wrongLength() ?? cause; }
}

/**
 * Stores a video sent as the request's whole body, streaming it to storage instead of holding it in
 * memory. Its first bytes must match its type, and its length must be stated and kept to.
 */
export async function storeVideoBody(config: PublishingConfig, bucket: R2Bucket, request: Request, dependencies: { now?: () => Date; id?: () => string } = {}): Promise<string> {
	const origin = publicOrigin(config);
	const type = (request.headers.get('Content-Type') ?? '').split(';')[0].trim().toLowerCase();
	const extension = types[type];
	if (!VIDEO_TYPES.has(type) || !extension) throw error(415, 'Unsupported media type');
	const stated = request.headers.get('Content-Length');
	if (!stated || !/^\d+$/.test(stated)) throw error(411, 'Send the video with its length');
	const length = Number(stated);
	if (!length) throw error(400, 'File is empty');
	if (length > MAX_VIDEO_BYTES) throw error(413, 'Video exceeds 95 MiB');
	const { value, wrongLength } = await checkedStream(request, length, type);
	const now = dependencies.now?.() ?? new Date();
	const key = `${now.toISOString().slice(0, 7).replace('-', '/')}/${dependencies.id?.() ?? crypto.randomUUID()}.${extension}`;
	if (!keyPattern.test(key)) throw error(503, 'Could not generate media key');
	try {
		const result = await bucket.put(`publishing/${key}`, value, { onlyIf: { etagDoesNotMatch: '*' }, httpMetadata: { contentType: type, cacheControl: 'public, max-age=31536000, immutable' } });
		if (!result) throw new Error('Key collision');
	} catch { throw wrongLength() ?? error(503, 'Media storage unavailable; check before retrying'); }
	return origin ? new URL(`publishing/${key}`, origin).href : new URL(`/media/${key}`, request.url).href;
}

/** The media type of an upload Micropub can store, or undefined. */
export function mediaKind(file: File): 'photo' | 'video' | 'audio' | undefined {
	const type = file.type.toLowerCase();
	if (!types[type]) return;
	return type.startsWith('image/') ? 'photo' : type.startsWith('video/') ? 'video' : 'audio';
}

/** `videoBody` lets a video come as the request's whole body: the site's own editors send them so; the Micropub media endpoint keeps to the spec's multipart form. */
export function createMediaHandler(config: PublishingConfig | undefined, bucket: R2Bucket | undefined, dependencies: { fetcher?: Fetcher; now?: () => Date; id?: () => string; videoBody?: boolean } = {}) {
	return async (request: Request): Promise<Response> => {
		try {
			if (!config || !bucket) throw error(503, 'Media publishing is not configured');
			publicOrigin(config);
			if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
			if (request.method !== 'POST') return new Response(null, { status: 405, headers: { ...cors, Allow: 'POST, OPTIONS' } });
			await authorize(request, 'media', config, dependencies.fetcher);
			if (dependencies.videoBody && isVideoBody(request)) return new Response(null, { status: 201, headers: { ...cors, Location: await storeVideoBody(config, bucket, request, dependencies) } });
			const contentType = request.headers.get('Content-Type') ?? '';
			if (!/^multipart\/form-data\s*;/i.test(contentType)) throw error(415, 'Use multipart/form-data with one file');
			const bytes = await boundedBody(request);
			let form: FormData;
			try { form = await new Response(bytes, { headers: { 'Content-Type': contentType } }).formData(); }
			catch { throw error(400, 'Malformed multipart upload'); }
			const files = form.getAll('file');
			if (files.length !== 1 || typeof files[0] === 'string' || [...form.keys()].some(key => key !== 'file')) throw error(400, 'Send exactly one file');
			return new Response(null, { status: 201, headers: { ...cors, Location: await storeMedia(config, bucket, files[0], dependencies, request.url) } });
		} catch (cause) {
			const failure = cause instanceof ProtocolError ? cause : error(400, 'Invalid upload request');
			return Response.json({ error: failure.code, error_description: failure.message }, { status: failure.status, headers: { ...cors, ...(failure.status === 401 ? { 'WWW-Authenticate': 'Bearer' } : {}) } });
		}
	};
}

/** Public, immutable media only. Publishing disablement must not break existing media URLs. */
export async function serveMedia(request: Request, key: string, bucket?: R2Bucket): Promise<Response> {
	if (!keyPattern.test(key) && !socialKeyPattern.test(key)) return new Response(null, { status: 404 });
	if (!bucket) return new Response(null, { status: 503 });
	if (!['GET', 'HEAD'].includes(request.method)) return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
	try {
		const object = await bucket.head(`publishing/${key}`);
		if (!object || !types[object.httpMetadata?.contentType ?? '']) return new Response(null, { status: 404 });
		const headers = new Headers({ 'Content-Type': object.httpMetadata!.contentType!, 'Content-Length': String(object.size), ETag: object.httpEtag, 'Cache-Control': 'public, max-age=31536000, immutable', 'Accept-Ranges': 'bytes', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox", 'Access-Control-Allow-Origin': '*' });
		const etags = request.headers.get('If-None-Match')?.split(',').map(tag => tag.trim().replace(/^W\//, ''));
		if (etags?.some(tag => tag === '*' || tag === object.httpEtag)) { headers.delete('Content-Length'); return new Response(null, { status: 304, headers }); }
		if (request.method === 'HEAD') return new Response(null, { headers });
		let range: { offset: number; length: number } | undefined;
		const requestedRange = request.headers.get('Range');
		if (requestedRange && (!request.headers.has('If-Range') || request.headers.get('If-Range') === object.httpEtag)) {
			const match = requestedRange.match(/^bytes=(\d*)-(\d*)$/);
			let start = NaN, end = NaN;
			if (match && (match[1] || match[2])) {
				start = match[1] ? Number(match[1]) : Math.max(0, object.size - Number(match[2]));
				end = match[1] ? (match[2] ? Math.min(Number(match[2]), object.size - 1) : object.size - 1) : object.size - 1;
				if (!match[1] && Number(match[2]) === 0) start = NaN;
			}
			if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start < 0 || start >= object.size || end < start) return new Response(null, { status: 416, headers: { 'Content-Range': `bytes */${object.size}`, 'Cache-Control': 'no-store' } });
			range = { offset: start, length: end - start + 1 };
			headers.set('Content-Length', String(range.length));
			headers.set('Content-Range', `bytes ${start}-${end}/${object.size}`);
		}
		const result = await bucket.get(`publishing/${key}`, range ? { range } : undefined);
		if (!result) return new Response(null, { status: 404 });
		return new Response(result.body, { status: range ? 206 : 200, headers });
	} catch { return new Response(null, { status: 503, headers: { 'Cache-Control': 'no-store' } }); }
}
