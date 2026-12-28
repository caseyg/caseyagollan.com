import { expect, test } from 'bun:test';
import { GALLERY_PAGE } from '../src/lib/media-gallery';
import type { Post } from '../src/lib/posts-types';
import { firstPage, listScope, PAGE_SIZE } from '../src/lib/server/list-pages';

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
	expect(posts).toHaveLength(GALLERY_PAGE);
	expect(pages?.totalPages).toBe(3);
});

test('a list offers "by Casey" only where it holds Casey’s posts and other people’s', () => {
	const mine = post(1);
	const liked = post(2, { type: 'like', content: '' });
	expect(listScope([mine, liked], { tags: ['Mastodon'] })).toEqual({ types: [], tags: ['mastodon'], years: [] });
	expect(listScope([mine, post(3)], { tags: ['mastodon'] })).toBeUndefined();
	expect(listScope([liked], { tags: ['mastodon'] })).toBeUndefined();
	// Tags under a parent count as its own.
	expect(listScope([post(4, { category: ['pesos'] }), liked], { tags: ['pesos', 'mastodon'] })?.tags).toEqual(['mastodon', 'pesos']);
});
