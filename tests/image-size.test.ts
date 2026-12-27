import { describe, expect, test } from 'bun:test';
import { imageShape, parseImageSize, parseVideoSize } from '../src/lib/image-size';
import { measureImage, measureVideo } from '../src/lib/server/measure-image';
import { createPostReader } from '../src/lib/server/build-posts';
import { articleLead } from '../src/lib/post-lead';

const png = (width: number, height: number) => {
	const bytes = new Uint8Array(24);
	const view = new DataView(bytes.buffer);
	view.setUint32(0, 0x89504e47); view.setUint32(4, 0x0d0a1a0a); view.setUint32(8, 13);
	bytes.set([73, 72, 68, 82], 12);
	view.setUint32(16, width); view.setUint32(20, height);
	return bytes;
};

describe('imageShape', () => {
	test('wide pictures from a little wider than 4:3', () => {
		expect(imageShape({ width: 1438, height: 312 })).toBe('wide');
		expect(imageShape({ width: 1600, height: 900 })).toBe('wide');
		expect(imageShape({ width: 1200, height: 900 })).toBe('square');
	});
	test('tall and square pictures', () => {
		expect(imageShape({ width: 695, height: 909 })).toBe('tall');
		expect(imageShape({ width: 500, height: 500 })).toBe('square');
	});
	test('no shape without a size', () => {
		expect(imageShape(undefined)).toBeUndefined();
		expect(imageShape({ width: 100 })).toBeUndefined();
		expect(imageShape({ width: 0, height: 0 })).toBeUndefined();
	});
});

describe('parseImageSize', () => {
	test('PNG', () => expect(parseImageSize(png(1438, 312))).toEqual({ width: 1438, height: 312 }));
	test('GIF', () => {
		const bytes = new Uint8Array(10);
		bytes.set([71, 73, 70, 56, 57, 97, 0x40, 0x01, 0xf0, 0x00]);
		expect(parseImageSize(bytes)).toEqual({ width: 320, height: 240 });
	});
	test('JPEG, past a segment before the frame header', () => {
		const bytes = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x01, 0x2c, 0x02, 0x58, 0x03, 0, 0, 0, 0]);
		expect(parseImageSize(bytes)).toEqual({ width: 600, height: 300 });
	});
	test('WebP (VP8X)', () => {
		const bytes = new Uint8Array(30);
		bytes.set([82, 73, 70, 70, 0, 0, 0, 0, 87, 69, 66, 80, 86, 80, 56, 88], 0);
		bytes.set([0x1f, 0x03, 0x00], 24); // 800 - 1
		bytes.set([0x57, 0x02, 0x00], 27); // 600 - 1
		expect(parseImageSize(bytes)).toEqual({ width: 800, height: 600 });
	});
	test('anything else has none', () => {
		expect(parseImageSize(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeUndefined();
		expect(parseImageSize(new Uint8Array(0))).toBeUndefined();
	});
});

describe('measureImage', () => {
	test('asks once per address and reads the size', async () => {
		let asked = 0;
		const fetcher = (async () => { asked += 1; return new Response(png(40, 20)); }) as unknown as typeof fetch;
		expect(await measureImage('https://example.com/measure-once.png', fetcher)).toEqual({ width: 40, height: 20 });
		await measureImage('https://example.com/measure-once.png', fetcher);
		expect(asked).toBe(1);
	});
	test('no size when the picture cannot be reached, or is not on the web', async () => {
		const failing = (async () => { throw new Error('offline'); }) as unknown as typeof fetch;
		expect(await measureImage('https://example.com/measure-offline.png', failing)).toBeUndefined();
		expect(await measureImage('/sisu.gif', failing)).toBeUndefined();
	});
});

test('the post reader sizes an article’s main image and each post’s first photo', async () => {
	const article = '---\ntitle: Wide\ndate: 2026-12-06T12:00:00Z\nfeatured:\n  - https://example.com/wide.png\n---\nWords.';
	const note = '---\ndate: 2026-12-06T12:00:00Z\nphoto:\n  - https://example.com/note.png\n---\nWords.';
	const asked: string[] = [];
	const read = createPostReader({ '/content/articles/2026-12-06-wide.md': article, '/content/notes/2026-12-06-note.md': note }, false, async (url) => { asked.push(url); return { width: 1438, height: 312 }; });
	const posts = await read();
	expect(asked.sort()).toEqual(['https://example.com/note.png', 'https://example.com/wide.png']);
	expect(posts.find((post) => post.type === 'note')!.photo).toEqual([{ url: 'https://example.com/note.png', alt: undefined, width: 1438, height: 312 }]);
	const wide = posts.find((post) => post.type === 'article')!;
	expect(articleLead(wide)).toEqual([{ url: 'https://example.com/wide.png', width: 1438, height: 312 }]);
});

/** A QuickTime box: its size, its four-letter name, what it holds. */
const box = (name: string, ...parts: Uint8Array[]) => {
	const length = parts.reduce((sum, part) => sum + part.length, 8);
	const bytes = new Uint8Array(length);
	new DataView(bytes.buffer).setUint32(0, length);
	bytes.set(new TextEncoder().encode(name), 4);
	let at = 8;
	for (const part of parts) { bytes.set(part, at); at += part.length; }
	return bytes;
};
const track = (width: number, height: number, sideways = false) => {
	const body = new Uint8Array(84);
	const view = new DataView(body.buffer);
	view.setInt32(40, sideways ? 0 : 65536);
	view.setInt32(44, sideways ? 65536 : 0);
	view.setUint32(76, width * 65536);
	view.setUint32(80, height * 65536);
	return box('trak', box('tkhd', body));
};

describe('video sizes', () => {
	test('the first track with a picture, past a sound track', () => {
		expect(parseVideoSize(box('moov', track(0, 0), track(1002, 1204)))).toEqual({ width: 1002, height: 1204 });
	});
	test('a phone held upright records on its side', () => {
		expect(parseVideoSize(box('moov', track(1920, 1080, true)))).toEqual({ width: 1080, height: 1920 });
	});
	test('finds the index after the frames without reading them', async () => {
		const file = new Uint8Array([...box('ftyp', new Uint8Array(12)), ...box('mdat', new Uint8Array(5000)), ...box('moov', track(640, 360))]);
		let read = 0;
		const fetcher = (async (_url: string, init: RequestInit) => {
			const [, from, to] = new Headers(init.headers).get('range')!.match(/(\d+)-(\d+)/)!;
			const part = file.slice(Number(from), Number(to) + 1);
			read += part.length;
			return new Response(part, { status: 206 });
		}) as unknown as typeof fetch;
		expect(await measureVideo('https://example.com/film.mov', fetcher)).toEqual({ width: 640, height: 360 });
		expect(read).toBeLessThan(500);
	});
	test('a server that ignores ranges is not read past its start', async () => {
		const file = new Uint8Array([...box('mdat', new Uint8Array(5000)), ...box('moov', track(640, 360))]);
		const fetcher = (async () => new Response(file)) as unknown as typeof fetch;
		expect(await measureVideo('https://example.com/whole.mov', fetcher)).toBeUndefined();
	});
});
