import { describe, expect, test } from 'bun:test';
import { looksLikeImage, networkOfLink, photosByPost, pictureOf } from './property-previews';

describe('property previews', () => {
	test('tells Bluesky and Mastodon post links apart', () => {
		expect(networkOfLink('https://bsky.app/profile/caseyagollan.com/post/3n42jhygw')).toBe('bluesky');
		expect(networkOfLink('https://social.coop/@caseyg/117743479808738060')).toBe('mastodon');
		expect(networkOfLink('https://example.com/a-post/')).toBeUndefined();
	});
	test('reads pictures as URLs or objects', () => {
		expect(pictureOf('https://files.example.com/a.jpg')).toEqual({ url: 'https://files.example.com/a.jpg', alt: '' });
		expect(pictureOf({ value: 'https://files.example.com/a.jpg', alt: 'A' })).toEqual({ url: 'https://files.example.com/a.jpg', alt: 'A' });
		expect(pictureOf(3)).toBeUndefined();
		expect(looksLikeImage('https://files.example.com/a.JPG?x=1')).toBe(true);
		expect(looksLikeImage('https://example.com/post/')).toBe(false);
	});
	test('places photos on thread posts', () => {
		const photos = ['a', 'b', 'c', 'd'].map(name => ({ url: `https://x/${name}.jpg`, alt: '' }));
		const placed = photosByPost(photos, [0, '2', -1]);
		expect(placed.get(0)?.map(photo => photo.url)).toEqual(['https://x/a.jpg', 'https://x/d.jpg']);
		expect(placed.get(2)?.map(photo => photo.url)).toEqual(['https://x/b.jpg']);
		expect(placed.has(1)).toBe(false);
	});
});
