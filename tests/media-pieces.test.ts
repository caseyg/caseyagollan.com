import { describe, expect, test } from 'bun:test';
import { mediaUpload, uploadFailure } from '../src/lib/inline-image';
import { fileSize, MAX_LARGE_VIDEO_BYTES, MAX_MEDIA_BYTES, PIECE_BYTES } from '../src/lib/media-limits';
import { sendInPieces, type Sending } from '../src/lib/media-pieces';
import { createPiecesHandler } from '../src/lib/server/publishing/media-pieces';
import type { PublishingConfig } from '../src/lib/server/publishing/micropub';

const config = { me: 'https://caseyagollan.com/', mediaBaseUrl: 'https://files.example/' } as PublishingConfig;
const id = '11111111-1111-4111-8111-111111111111';

/** R2's multipart uploads, as strict as R2 is about sizes and etags. */
function fakeBucket() {
	const stored = new Map<string, Uint8Array>(), open = new Map<string, Map<number, Uint8Array>>();
	const bucket = {
		async createMultipartUpload(key: string) { open.set(key, new Map()); return { key, uploadId: 'upload-1' }; },
		resumeMultipartUpload: (key: string, uploadId: string) => ({
			async uploadPart(number: number, value: ArrayBuffer | ReadableStream) {
				const parts = open.get(key);
				if (!parts || uploadId !== 'upload-1') throw new Error('NoSuchUpload (10024)');
				parts.set(number, new Uint8Array(await new Response(value as BodyInit).arrayBuffer()));
				return { partNumber: number, etag: `etag-${number}` };
			},
			async complete(list: { partNumber: number; etag: string }[]) {
				const parts = open.get(key);
				if (!parts) throw new Error('NoSuchUpload (10024)');
				const bytes = list.map(({ partNumber, etag }) => { if (etag !== `etag-${partNumber}`) throw new Error('InvalidPart (10025)'); return parts.get(partNumber)!; });
				if (bytes.slice(0, -1).some(part => part.length !== bytes[0].length)) throw new Error('InvalidPart (10048)');
				const whole = new Uint8Array(await new Blob(bytes as BlobPart[]).arrayBuffer());
				stored.set(key, whole); open.delete(key);
				return { size: whole.length };
			},
			async abort() { open.delete(key); }
		}),
		async head(key: string) { const bytes = stored.get(key); return bytes ? { size: bytes.length } : null; }
	} as unknown as R2Bucket;
	return { bucket, stored, open };
}

const video = (size: number) => {
	const bytes = new Uint8Array(size).map((_, index) => index * 31 >> 8);
	bytes.set([0, 0, 0, 24, ...[...'ftypisom'].map(char => char.charCodeAt(0))]);
	return new File([bytes], 'long.webm.mp4', { type: 'video/mp4' });
};

function site(trouble: (request: { method: string; url: URL; count: number }) => Response | 'lost' | 'answer lost' | undefined = () => undefined) {
	const r2 = fakeBucket();
	const handler = createPiecesHandler(config, r2.bucket, { now: () => new Date('2026-12-30T17:00:00Z'), id: () => id });
	const asked: string[] = [];
	const fetcher = (async (input: string, init: RequestInit) => {
		const url = new URL(input, 'https://caseyagollan.com');
		const name = `${init.method} ${url.searchParams.get('piece') ?? ''}`.trim();
		asked.push(name);
		const wrong = trouble({ method: init.method!, url, count: asked.filter(one => one === name).length });
		if (wrong === 'lost') throw new TypeError('Failed to fetch');
		if (wrong instanceof Response) return wrong;
		const body = init.body instanceof Blob ? await init.body.arrayBuffer() : init.body;
		const headers = new Headers(init.headers);
		if (body instanceof ArrayBuffer) headers.set('Content-Length', String(body.byteLength));
		const response = await handler(new Request(url, { method: init.method, headers, body }));
		if (wrong === 'answer lost') throw new TypeError('Failed to fetch');
		return response;
	}) as unknown as typeof fetch;
	return { ...r2, asked, fetcher, handler };
}
const wait = async () => {};
const key = `publishing/2026/12/${id}.mp4`;

describe('large videos in pieces', () => {
	test('arrive as the same file, with how far they have got', async () => {
		const { fetcher, stored, asked } = site();
		const file = video(PIECE_BYTES * 3 + 1234);
		const seen: [Sending, boolean][] = [];
		expect(await sendInPieces(file, { csrf: 'word', fetcher, wait, watch: (sending, over) => seen.push([sending, over]) })).toBe(`https://files.example/${key}`);
		expect(Bun.hash(stored.get(key)!)).toBe(Bun.hash(await file.arrayBuffer()));
		expect(asked).toEqual(['POST', 'PUT 1', 'PUT 2', 'PUT 3', 'PUT 4', 'POST']);
		expect(seen[0][0].sent).toBe(0);
		expect(seen.at(-1)![0].sent).toBe(file.size);
		expect(seen.map(([, over]) => over).filter(Boolean)).toHaveLength(1);
	});

	test('a video of exactly whole pieces has no empty last one', async () => {
		const { fetcher, stored } = site();
		await sendInPieces(video(PIECE_BYTES * 2), { csrf: 'word', fetcher, wait });
		expect(stored.get(key)!.length).toBe(PIECE_BYTES * 2);
	});

	test('a dropped piece is sent again, and only that one', async () => {
		const { fetcher, stored, asked } = site(({ url, count }) => url.searchParams.get('piece') === '2' && count <= 2 ? (count === 1 ? 'lost' : new Response('bad gateway', { status: 502 })) : undefined);
		const waited: number[] = [], seen: boolean[] = [];
		const file = video(PIECE_BYTES * 3);
		await sendInPieces(file, { csrf: 'word', fetcher, wait: async seconds => { waited.push(seconds); }, watch: ({ waiting }) => seen.push(waiting) });
		expect(asked.filter(one => one === 'PUT 2')).toHaveLength(3);
		expect(asked.filter(one => one === 'PUT 3')).toHaveLength(1);
		expect(waited).toEqual([1, 2]);
		expect(seen).toContain(true);
		expect(seen.at(-1)).toBe(false);
		expect(stored.get(key)!.length).toBe(file.size);
	});

	test('joining is safe to ask twice, when the first answer is lost', async () => {
		const { fetcher } = site(({ method, url, count }) => method === 'POST' && url.searchParams.has('upload') && count === 2 ? 'answer lost' : undefined);
		expect(await sendInPieces(video(PIECE_BYTES + 5), { csrf: 'word', fetcher, wait })).toBe(`https://files.example/${key}`);
	});

	test('gives up in plain words when the connection never comes back, and drops what was sent', async () => {
		const { fetcher, open, asked } = site(({ method, url }) => method === 'PUT' && url.searchParams.get('piece') === '2' ? 'lost' : undefined);
		await expect(sendInPieces(video(PIECE_BYTES * 2), { csrf: 'word', fetcher, wait })).rejects.toThrow('The connection was lost.');
		await Bun.sleep(5);
		expect(asked.at(-1)).toBe('DELETE');
		expect(open.size).toBe(0);
	});

	test('a refusal is final', async () => {
		const { fetcher, asked } = site();
		const picture = new File([new Uint8Array(PIECE_BYTES * 2)], 'a.mp4', { type: 'video/mp4' });
		await expect(sendInPieces(picture, { csrf: 'word', fetcher, wait })).rejects.toThrow('Unsupported or mismatched media type');
		expect(asked.filter(one => one.startsWith('PUT'))).toEqual(['PUT 1']);
	});

	test('stopping ends it quietly', async () => {
		const { fetcher, stored } = site();
		const file = video(PIECE_BYTES * 4);
		const cause = await sendInPieces(file, { csrf: 'word', fetcher, wait, watch: sending => { if (sending.sent) sending.stop(); } }).catch(failure => failure);
		expect(uploadFailure(file, cause)).toBe('');
		expect(stored.size).toBe(0);
	});

	test('the endpoint refuses what doesn’t add up', async () => {
		const { handler, open } = site();
		const ask = (method: string, query: Record<string, string>, body?: string) => handler(new Request(`https://caseyagollan.com/new/media/pieces?${new URLSearchParams(query)}`, { method, body, headers: body ? { 'Content-Length': String(body.length) } : {} }));
		expect((await ask('POST', { type: 'text/html', size: '5' })).status).toBe(415);
		expect((await ask('POST', { type: 'video/mp4', size: String(MAX_LARGE_VIDEO_BYTES + 1) })).status).toBe(413);
		expect((await ask('POST', { type: 'video/mp4', size: 'lots' })).status).toBe(400);
		const place = { key: `2026/12/${id}.mp4`, upload: 'upload-1', size: '100' };
		expect((await ask('PUT', { ...place, key: '../secret.mp4', piece: '1' }, 'x')).status).toBe(400);
		expect((await ask('PUT', { ...place, piece: '2' }, 'x')).status).toBe(400);
		expect((await ask('PUT', { ...place, piece: '1' }, 'short')).status).toBe(400);
		expect((await ask('POST', place, '[]')).status).toBe(400);
		expect(open.size).toBe(0);
	});
});

describe('what the editors send', () => {
	test('a large video goes in pieces; a file over the limit is refused before it is sent', async () => {
		const { fetcher, asked } = site();
		await mediaUpload('word', fetcher)(video(PIECE_BYTES + 1));
		expect(asked[1]).toBe('PUT 1');
		const huge = (type: string, size: number) => Object.defineProperty(new File(['x'], 'huge', { type }), 'size', { value: size });
		const none = (() => { throw new Error('sent'); }) as unknown as typeof fetch;
		await expect(mediaUpload('word', none)(huge('video/mp4', 6 * 1024 ** 3))).rejects.toThrow('This file is 6 GB. Videos can be up to 5 GB.');
		await expect(mediaUpload('word', none)(huge('image/png', MAX_MEDIA_BYTES + 6 * 1024 ** 2))).rejects.toThrow('This file is 31 MB. Pictures and recordings can be up to 25 MB.');
	});

	test('sizes read plainly', () => {
		expect([0, 300_000, 824 * 1024 ** 2, 1.4 * 1024 ** 3].map(fileSize)).toEqual(['0 MB', '0.3 MB', '824 MB', '1.4 GB']);
	});
});
