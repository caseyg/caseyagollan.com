import { describe, expect, test } from 'bun:test';
import { altFromName, imageFiles, imageMarkdown, insertBlock, lineEnd, mediaFiles, mediaUpload, pastedLink, settleMark, uploadingMark } from '../src/lib/inline-image';
import { isVideoAddress } from '../src/lib/markdown-figure';

describe('pictures dropped into a post’s text', () => {
	test('the stand-in line names the file and is never repeated', () => {
		expect(uploadingMark('Screen Shot.png')).toBe('![Uploading Screen Shot…]()');
		const first = uploadingMark('a.png');
		expect(uploadingMark('a.png', `x\n\n${first}`)).toBe('![Uploading a 2…]()');
		expect(uploadingMark('')).toBe('![Uploading image…]()');
	});

	test('alt text starts as the file’s name, without marks Markdown would read', () => {
		expect(altFromName('IMG_0001.final.JPG')).toBe('IMG_0001.final');
		expect(altFromName('a [b].png')).toBe('a b');
		expect(imageMarkdown('https://files.example/a.png', 'cat photo.png')).toBe('![cat photo](https://files.example/a.png)');
	});

	test('a picture goes in as a paragraph of its own where the cursor is', () => {
		expect(insertBlock('', 0, 'X')).toEqual({ text: 'X', cursor: 1 });
		expect(insertBlock('one two', 3, 'X')).toEqual({ text: 'one\n\nX\n\n two', cursor: 8 });
		expect(insertBlock('one', 3, 'X')).toEqual({ text: 'one\n\nX', cursor: 6 });
		expect(insertBlock('one\n\ntwo', 5, 'X')).toEqual({ text: 'one\n\nX\n\ntwo', cursor: 8 });
		expect(insertBlock('one\n', 4, 'X').text).toBe('one\n\nX');
		expect(insertBlock('one\n\ntwo', 3, 'X').text).toBe('one\n\nX\n\ntwo');
		expect(insertBlock('one', 99, 'X').text).toBe('one\n\nX');
	});

	test('a dropped picture goes under the line it was dropped on', () => {
		expect(lineEnd('one two\n\nthree', 2)).toBe(7);
		expect(lineEnd('one two\n\nthree', 7)).toBe(7);
		expect(lineEnd('one two\n\nthree', 11)).toBe(14);
	});

	test('the stand-in becomes the image, or goes without a trace', () => {
		const mark = uploadingMark('a.png');
		const text = insertBlock('one two', 3, mark).text;
		expect(settleMark(text, mark, '![a](/a.png)')).toBe('one\n\n![a](/a.png)\n\n two');
		expect(settleMark(text, mark, '')).toBe('one\n\n two');
		expect(settleMark(mark, mark, '')).toBe('');
		expect(settleMark('typed over', mark, '![a](/a.png)')).toBe('typed over');
	});

	test('the upload answers with the address the media endpoint gives', async () => {
		const seen: Request[] = [];
		const ok = mediaUpload('word', (async (input: RequestInfo | URL, init?: RequestInit) => {
			seen.push(new Request(new URL(String(input), 'https://example.com'), init));
			return new Response(null, { status: 201, headers: { Location: 'https://files.example/a.png' } });
		}) as typeof fetch);
		expect(await ok(new File(['x'], 'a.png', { type: 'image/png' }))).toBe('https://files.example/a.png');
		expect(seen[0].headers.get('x-csrf-token')).toBe('word');
		const refused = mediaUpload('word', (async () => Response.json({ error_description: 'Too large.' }, { status: 413 })) as unknown as typeof fetch);
		expect(refused(new File(['x'], 'a.png'))).rejects.toThrow('Too large.');
	});

	test('an address pasted over selected words links them', () => {
		expect(pastedLink('https://example.com/a', 'these words')).toBe('[these words](https://example.com/a)');
		expect(pastedLink(' https://example.com/a\n', ' words ')).toBe(' [words](https://example.com/a) ');
		expect(pastedLink('https://en.wikipedia.org/wiki/Moor_(landform)', 'a [moor]')).toBe('[a \\[moor\\]](https://en.wikipedia.org/wiki/Moor_%28landform%29)');
		// Pasted as usual: not one address, nothing selected, across lines, or over an address.
		expect(pastedLink('see https://example.com', 'words')).toBeNull();
		expect(pastedLink('https://example.com', '')).toBeNull();
		expect(pastedLink('https://example.com', 'one\ntwo')).toBeNull();
		expect(pastedLink('https://example.com', 'https://old.example')).toBeNull();
	});

	test('videos go into the text as Markdown images, sent as the file alone', async () => {
		const transfer = { files: [new File(['x'], 'a.png', { type: 'image/png' }), new File(['x'], 'b.mp4', { type: 'video/mp4' }), new File(['x'], 'c.txt', { type: 'text/plain' })] } as unknown as DataTransfer;
		expect(imageFiles(transfer).map(file => file.name)).toEqual(['a.png']);
		expect(mediaFiles(transfer).map(file => file.name)).toEqual(['a.png', 'b.mp4']);
		const seen: Request[] = [];
		const send = mediaUpload('word', (async (input: RequestInfo | URL, init?: RequestInit) => {
			seen.push(new Request(new URL(String(input), 'https://example.com'), init));
			return new Response(null, { status: 201, headers: { Location: 'https://files.example/b.mp4' } });
		}) as typeof fetch);
		expect(await send(new File(['video'], 'b.mp4', { type: 'video/mp4' }))).toBe('https://files.example/b.mp4');
		expect(seen[0].headers.get('content-type')).toBe('video/mp4');
		expect(await seen[0].text()).toBe('video');
		expect(isVideoAddress('https://files.example/b.mp4')).toBe(true);
		expect(isVideoAddress('https://files.example/b.MOV?x=1')).toBe(true);
		expect(isVideoAddress('https://files.example/b.png')).toBe(false);
	});

	test('a phone’s .mov is sent as an MP4', async () => {
		const seen: Request[] = [];
		const send = mediaUpload('word', (async (input: RequestInfo | URL, init?: RequestInit) => {
			seen.push(new Request(new URL(String(input), 'https://example.com'), init));
			return new Response(null, { status: 201, headers: { Location: 'https://files.example/a.mp4' } });
		}) as typeof fetch);
		const mov = new File([await Bun.file(new URL('./fixtures/clip.mov', import.meta.url)).arrayBuffer()], 'a.mov', { type: 'video/quicktime' });
		await send(mov);
		expect(seen[0].headers.get('content-type')).toBe('video/mp4');
		expect(String.fromCharCode(...new Uint8Array(await seen[0].arrayBuffer()).slice(4, 12))).toBe('ftypisom');
	});
});
