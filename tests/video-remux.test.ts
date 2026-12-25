import { describe, expect, test } from 'bun:test';
import { webVideo } from '../src/lib/video-remux';

const clip = async () => new File([await Bun.file(new URL('./fixtures/clip.mov', import.meta.url)).arrayBuffer()], 'Screen Recording.mov', { type: 'video/quicktime' });

/** Top-level boxes, and every chunk offset in the index. */
function read(bytes: Uint8Array) {
	const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
	const type = (at: number) => String.fromCharCode(...bytes.slice(at + 4, at + 8));
	const boxes: { type: string; start: number; size: number }[] = [];
	for (let at = 0; at < bytes.length; at += view.getUint32(at)) boxes.push({ type: type(at), start: at, size: view.getUint32(at) });
	const offsets: number[] = [];
	const walk = (start: number, end: number) => {
		for (let at = start; at < end; at += view.getUint32(at)) {
			const name = type(at);
			if (['moov', 'trak', 'mdia', 'minf', 'stbl'].includes(name)) walk(at + 8, at + view.getUint32(at));
			if (name === 'stco') for (let index = 0; index < view.getUint32(at + 12); index++) offsets.push(view.getUint32(at + 16 + index * 4));
		}
	};
	const moov = boxes.find(box => box.type === 'moov')!;
	walk(moov.start + 8, moov.start + moov.size);
	return { boxes, offsets };
}

describe('phone videos repackaged for the web', () => {
	test('a .mov becomes an MP4 with its index first and every chunk where the index says', async () => {
		const original = await clip();
		const before = new Uint8Array(await original.arrayBuffer());
		const made = await webVideo(original);
		expect(made.name).toBe('Screen Recording.mp4');
		expect(made.type).toBe('video/mp4');
		const after = new Uint8Array(await made.arrayBuffer());
		const old = read(before), now = read(after);
		expect(now.boxes.map(box => box.type)).toEqual(['ftyp', 'moov', 'mdat']);
		expect(String.fromCharCode(...after.slice(8, 12))).toBe('isom');
		// The same bytes sit at each chunk's new place.
		expect(now.offsets.length).toBe(old.offsets.length);
		now.offsets.forEach((offset, index) => expect([...after.slice(offset, offset + 16)]).toEqual([...before.slice(old.offsets[index], old.offsets[index] + 16)]));
		const mdat = (bytes: Uint8Array, box: { start: number; size: number }) => [...bytes.slice(box.start, box.start + box.size)];
		expect(mdat(after, now.boxes[2])).toEqual(mdat(before, old.boxes.find(box => box.type === 'mdat')!));
	});

	test('an MP4 already set for the web, and anything unreadable, comes back as it was', async () => {
		const made = await webVideo(await clip());
		expect(await webVideo(made)).toBe(made);
		const broken = new File([new Uint8Array([0, 0, 0, 99, 102, 116, 121, 112])], 'a.mov', { type: 'video/quicktime' });
		expect(await webVideo(broken)).toBe(broken);
		const webm = new File(['x'], 'a.webm', { type: 'video/webm' });
		expect(await webVideo(webm)).toBe(webm);
	});
});
