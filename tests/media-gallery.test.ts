import { expect, test } from 'bun:test';
import { galleryPlan, galleryView, mediaHref, tilesPath, withView } from '../src/lib/media-gallery';
import type { Post } from '../src/lib/posts-types';
import { mediaGalleries } from '../src/lib/server/media-gallery';
import type { SocialSnapshot } from '../src/lib/social-snapshots';

const post = (more: Partial<Post>) => ({ slug: 'one', type: 'note', date: '2026-01-02T23:30:00-05:00', content: '', filePath: '', ...more }) as Post;
const snapshot = (more: Partial<SocialSnapshot>) => ({ version: 1, url: 'https://example.com/1', platform: 'mastodon', author: { name: 'Ada', handle: '@ada@example.com', url: 'https://example.com/ada' }, published: '2026-01-01', fetchedAt: '2026-01-01', html: '', images: [], ...more }) as SocialSnapshot;
const srcs = (posts: Post[]) => mediaGalleries(posts).images.map((item) => item.src);

test('every picture of a post is listed, whatever the post’s type, once each', () => {
	const posts = [
		post({ type: 'photo', photo: [{ url: 'https://f.test/a.jpg', alt: 'A', width: 4, height: 3 }, { url: 'https://f.test/b.jpg' }] }),
		post({ type: 'article', slug: 'two', content: 'Hi ![Cat](https://f.test/c.png)', properties: { featured: ['https://f.test/c.png'] }, imageSizes: { 'https://f.test/c.png': { width: 9, height: 5 } } }),
		post({ slug: 'three', photo: [{ url: 'https://f.test/a.jpg' }] })
	];
	expect(srcs(posts)).toEqual(['https://f.test/a.jpg', 'https://f.test/b.jpg', 'https://f.test/c.png']);
	expect(mediaGalleries(posts).images[2]).toEqual({ src: 'https://f.test/c.png', alt: 'Cat', width: 9, height: 5, href: '/2026/01/02/two/', date: '2026-01-02', own: true });
});

test('pictures of liked and quoted posts say whose they are and are not Casey’s own', () => {
	const quote = snapshot({ author: { name: 'Bo', handle: '@bo', url: 'https://example.com/bo' }, images: [{ src: 'https://f.test/q.jpg', alt: '' }] });
	const posts = [post({ type: 'like', socialSnapshots: [snapshot({ images: [{ src: 'https://f.test/l.jpg', alt: 'L' }], quote })] })];
	expect(mediaGalleries(posts).images.map(({ src, by, own }) => [src, by, own])).toEqual([['https://f.test/l.jpg', 'Ada', undefined], ['https://f.test/q.jpg', 'Bo', undefined]]);
});

test('nothing behind a content warning, and none of Casey’s own posts a second time', () => {
	const images = [{ src: 'https://f.test/x.jpg', alt: '' }];
	const casey = { name: 'Casey', handle: '@caseyagollan.com', url: 'https://bsky.app/profile/caseyagollan.com' };
	expect(srcs([post({ type: 'repost', socialSnapshots: [snapshot({ images, warning: 'Eyes' }), snapshot({ images, author: casey })] })])).toEqual([]);
});

test('videos are those attached, in the words, saved with a liked post, and YouTube players', () => {
	const posts = [
		post({ type: 'video', video: [{ url: 'https://f.test/v.mp4' }] }),
		post({ type: 'article', content: '![Film](https://f.test/w.mov)\n\nhttps://youtu.be/LSHZ_b05W7o\n\n[a link](https://youtu.be/Dnto-zSKGko)' }),
		post({ type: 'like', socialSnapshots: [snapshot({ video: { poster: 'https://f.test/p.jpg', alt: 'P' } })] })
	];
	const { images, videos } = mediaGalleries(posts);
	expect(images).toEqual([]);
	expect(videos.map(({ src, video }) => [src, video])).toEqual([
		[undefined, 'https://f.test/v.mp4'],
		[undefined, 'https://f.test/w.mov'],
		['https://i.ytimg.com/vi/LSHZ_b05W7o/hqdefault.jpg', true],
		['https://f.test/p.jpg', true]
	]);
});

test('videos with a timelens keep its name, and are the ones that can be shown by it', () => {
	const posts = [
		post({ type: 'video', video: [{ url: 'https://f.test/v.mp4', timeline: 'aa' }] }),
		post({ type: 'article', content: '![Film](https://f.test/w.mov)', imageSizes: { 'https://f.test/w.mov': { timeline: 'bb' } } }),
		post({ type: 'like', socialSnapshots: [snapshot({ video: { src: 'https://f.test/s.mp4', alt: '', timeline: 'cc' } }), snapshot({ video: { poster: 'https://f.test/p.jpg', alt: '' } })] })
	];
	const { videos } = mediaGalleries(posts);
	expect(videos.map(({ timeline }) => timeline)).toEqual(['aa', 'bb', 'cc', undefined]);
	expect(galleryPlan(videos).strips.map(({ timeline }) => timeline)).toEqual(['aa', 'bb', 'cc']);
});

test('a player on another site is shown by its timelens once it has one', () => {
	const imageSizes = { 'https://www.youtube.com/embed/LSHZ_b05W7o': { timeline: 'yy' }, 'https://player.vimeo.com/video/123': { timeline: 'vv' } };
	const { videos } = mediaGalleries([post({ content: 'https://youtu.be/LSHZ_b05W7o\n\nhttps://vimeo.com/123\n\nhttps://vimeo.com/456', imageSizes })]);
	expect(videos.map(({ src, timeline, by }) => [src, timeline, by])).toEqual([
		['https://i.ytimg.com/vi/LSHZ_b05W7o/hqdefault.jpg', 'yy', 'YouTube'],
		['/timelens/vv.jpg', 'vv', 'Vimeo']
	]);
});

test('a bookmarked video is listed once it has a timelens', () => {
	const bookmark = (id: string, timeline?: string) => post({ type: 'bookmark', slug: id, bookmarkOf: `https://www.youtube.com/watch?v=${id}`, imageSizes: timeline ? { [`https://www.youtube.com/embed/${id}`]: { timeline } } : undefined });
	expect(mediaGalleries([bookmark('LSHZ_b05W7o', 'yy'), bookmark('Dnto-zSKGko')]).videos.map(({ src, timeline }) => [src, timeline])).toEqual([['https://i.ytimg.com/vi/LSHZ_b05W7o/hqdefault.jpg', 'yy']]);
});

test('the view of a wall is kept in its address, beside whatever else is there', () => {
	expect(withView('/posts/videos', 'timelens')).toBe('/posts/videos?view=timelens');
	expect(withView('/posts/filter?types=videos&years=2024,2025', 'timelens')).toBe('/posts/filter?types=videos&years=2024,2025&view=timelens');
	expect(withView('/posts/videos?by=casey&view=timelens', 'thumbnails')).toBe('/posts/videos?by=casey');
	expect([galleryView(new URLSearchParams('view=timelens')), galleryView(new URLSearchParams('view=odd'))]).toEqual(['timelens', 'thumbnails']);
});

test('each page of a gallery has one address', () => {
	expect(mediaHref('images')).toBe('/posts/images');
	expect(mediaHref('videos', true, 3)).toBe('/posts/videos?by=casey&page=3');
});

test('a gallery is planned from its shapes and the first tile of each month', () => {
	const item = (date: string, width?: number, height?: number) => ({ src: 'https://f.test/a.jpg', href: '/', date, width, height });
	expect(galleryPlan([item('2026-02-03', 400, 300), item('2026-02-01'), item('2025-12-31', 100, 1000)])).toEqual({
		shapes: [0.75, 1, 10],
		months: [['2026-02', 0], ['2025-12', 2]],
		strips: []
	});
	expect(galleryPlan([])).toEqual({ shapes: [], months: [], strips: [] });
	expect(tilesPath('images', true, 2)).toBe('/posts/images/page.json?by=casey&page=2');
	expect(tilesPath('videos', false, 5)).toBe('/posts/videos/page.json?page=5');
});
