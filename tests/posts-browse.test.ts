import { test, expect } from 'bun:test';
import { browseCounts, monthCounts, photoThumbPath, yearCounts } from '../src/lib/posts-browse';
import { firstPhoto } from '../utils/build-photo-thumbs';
import { authored } from '../src/lib/post-stats';

test('months end with the newest post and count back, a count per kind', () => {
	const note = (date: string) => ({ date, type: 'note' });
	expect(monthCounts([note('2026-12-03T10:00:00-05:00'), note('2026-12-01'), note('2026-10-09'), note('2025-01-01')], 3)).toEqual({ kinds: ['note'], months: [[1], [0], [2]] });
	expect(monthCounts([], 2)).toEqual({ kinds: [], months: [[], []] });
	// Across a new year, kinds in the tile's order whatever order they come in, the unnamed ones last as one.
	expect(monthCounts([{ date: '2026-01-05', type: 'rsvp' }, note('2026-01-02'), { date: '2025-12-31', type: 'article' }, { date: '2025-12-30', type: 'bookmark' }], 2)).toEqual({ kinds: ['article', 'note', 'other'], months: [[1, 0, 1], [0, 1, 1]] });
});

test('a picture and its small copy share a name', () => {
	expect(photoThumbPath('https://files.caseyagollan.com/publishing/2026/12/f7ddc827-ea06.jpg')).toBe('/thumbs/photos/f7ddc827-ea06.jpg');
	expect(photoThumbPath('https://example.com/a/IMG 4245.HEIC?size=large')).toBe('/thumbs/photos/IMG-4245.jpg');
	expect(firstPhoto('---\nphoto:\n  - url: https://example.com/one.jpg\n    alt: ""\n  - url: https://example.com/two.jpg\ndate: 2026-12-03\n---\nWords https://example.com/not-this.jpg')).toBe('https://example.com/one.jpg');
	expect(firstPhoto('---\nphoto:\n  - https://example.com/bare.jpg\n---\n')).toBe('https://example.com/bare.jpg');
	expect(firstPhoto('---\ntitle: None\n---\nhttps://example.com/x.jpg')).toBeUndefined();
});

test('years run from the first to the last with the empty ones between', () => {
	expect(yearCounts(['2018-05-01', '2018-06-01', '2021-01-01'])).toEqual([{ year: '2018', count: 2 }, { year: '2019', count: 0 }, { year: '2020', count: 0 }, { year: '2021', count: 1 }]);
	expect(yearCounts([])).toEqual([]);
});

test('the tiles count photos, and only Casey\'s own posts over time', () => {
	const posts = [
		{ type: 'photo', date: '2026-12-01', content: '', photo: [{ url: 'https://example.com/p/one.jpg', alt: 'One' }] },
		{ type: 'note', date: '2026-12-02', content: 'Hello' },
		{ type: 'like', date: '2026-12-03', content: '' },
		{ type: 'repost', date: '2026-12-03', content: '' },
		{ type: 'repost', date: '2026-11-03', content: 'A quote, with words.' }
	];
	const counts = browseCounts(posts, authored);
	expect(counts.photoCount).toBe(1);
	expect(counts.posts).toBe(3);
	expect(counts.photos).toEqual([{ src: '/thumbs/photos/one.jpg', alt: 'One' }]);
	expect(counts.kinds).toEqual(['note', 'photo', 'other']);
	expect(counts.months.slice(-2)).toEqual([[0, 0, 1], [1, 1, 0]]);
});

test('a block saved on Are.na is not Casey\'s own; a channel and any other bookmark are', () => {
	const from = (type: string, id: string) => authored({ type, content: 'Words', properties: { 'pesos-source': [id] } });
	expect(from('bookmark', 'arena:block:1')).toBe(false);
	expect(from('collection', 'arena:channel:1')).toBe(true);
	expect(from('bookmark', 'raindrop:1')).toBe(true);
});
