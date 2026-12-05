import { describe, expect, test } from 'bun:test';
import { addHomePicture, deleteHomePicture, mediaObject, readHomePictures } from '../src/lib/server/home-text';

/** Enough of an R2 bucket for these: text in, text out, delete. */
function bucket() {
	const kept = new Map<string, string>();
	return {
		kept,
		get: async (key: string) => (kept.has(key) ? { json: async () => JSON.parse(kept.get(key)!), text: async () => kept.get(key)! } : null),
		put: async (key: string, value: string) => void kept.set(key, value),
		delete: async (key: string) => void kept.delete(key)
	};
}

const id = '0f8fad5b-d9cb-469f-a165-70867728950e';
const url = `https://files.caseyagollan.com/publishing/2026/12/${id}.png`;

describe('pictures of the homepage text', () => {
	test('an address leads to its file in the media bucket, and nothing else does', () => {
		expect(mediaObject(url)).toBe(`publishing/2026/12/${id}.png`);
		expect(mediaObject(`https://preview.example/media/2026/12/${id}.webp`)).toBe(`publishing/2026/12/${id}.webp`);
		expect(mediaObject('https://files.caseyagollan.com/publishing/social/x.png')).toBeNull();
		expect(mediaObject(`https://files.caseyagollan.com/publishing/2026/12/${id}.mp4`)).toBeNull();
		expect(mediaObject('not an address')).toBeNull();
	});

	test('only a picture the list holds can be deleted', async () => {
		const state = bucket();
		const media = bucket();
		const other = `https://files.caseyagollan.com/publishing/2026/11/${id}.jpg`;
		media.kept.set(`publishing/2026/12/${id}.png`, 'png');
		media.kept.set(`publishing/2026/11/${id}.jpg`, 'a post’s photo');
		await addHomePicture(state as unknown as R2Bucket, { url, name: 'a.png', added: '2026-12-05T00:00:00.000Z' });
		expect(await deleteHomePicture(state as unknown as R2Bucket, media as unknown as R2Bucket, other)).toBeNull();
		expect(media.kept.has(`publishing/2026/11/${id}.jpg`)).toBe(true);
		expect(await deleteHomePicture(state as unknown as R2Bucket, media as unknown as R2Bucket, url)).toEqual([]);
		expect(media.kept.has(`publishing/2026/12/${id}.png`)).toBe(false);
		expect(await readHomePictures(state as unknown as R2Bucket)).toEqual([]);
	});
});
