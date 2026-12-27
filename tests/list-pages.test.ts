import { expect, test } from 'bun:test';
import type { Post } from '../src/lib/posts-types';
import { firstPage, PAGE_SIZE, PHOTO_PAGE_SIZE } from '../src/lib/server/list-pages';

const post = (n: number, more: Partial<Post> = {}) => ({ slug: `p${n}`, type: 'note', date: `2026-01-01T00:${String(n % 60).padStart(2, '0')}:00Z`, content: 'Words', category: ['Mastodon'], ...more }) as Post;

test('a short list is shown whole', () => {
	const posts = Array.from({ length: 5 }, (_, n) => post(n));
	expect(firstPage(posts, posts, { tags: ['mastodon'] })).toEqual({ posts });
});

test('a long list opens on the first page the filtered feed would cut', () => {
	const tagged = Array.from({ length: 130 }, (_, n) => post(n));
	const entries = [post(200, { category: ['other'] }), ...tagged];
	const { posts, pages } = firstPage(tagged, entries, { tags: ['Mastodon'] });
	expect(posts.map((one) => one.slug)).toEqual(tagged.slice(0, PAGE_SIZE).map((one) => one.slug));
	expect(pages).toEqual({ facets: { types: [], tags: ['mastodon'], years: [] }, totalPages: 7 });
});

test('photos alone get the gallery’s bigger page', () => {
	const photos = Array.from({ length: 130 }, (_, n) => post(n, { type: 'photo' }));
	const { posts, pages } = firstPage(photos, photos, { types: ['photo'] });
	expect(posts).toHaveLength(PHOTO_PAGE_SIZE);
	expect(pages?.totalPages).toBe(3);
});
