import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { createPostReader } from '../src/lib/server/build-posts';
import { renderSocialSnapshotBody } from '../src/lib/social-snapshots';

const note = (text: string) => `---\ndate: 2026-11-06T23:30:00-05:00\n---\n${text}`;

describe('build-scoped post parsing', () => {
	it('reuses parsed posts across simultaneous build requests', async () => {
		const markdown = { '/content/notes/2026-11-06-example.md': note('Original') };
		const read = createPostReader(markdown, true);
		const [first, second] = await Promise.all([read(), read()]);
		assert.strictEqual(first, second);
		markdown['/content/notes/2026-11-06-example.md'] = note('Changed');
		assert.equal((await read())[0].content.trim(), 'Original');
	});

	it('sees content edits when caching is disabled', async () => {
		const markdown = { '/content/notes/2026-11-06-example.md': note('Original') };
		const read = createPostReader(markdown, false);
		assert.equal((await read())[0].content.trim(), 'Original');
		markdown['/content/notes/2026-11-06-example.md'] = note('Changed');
		assert.equal((await read())[0].content.trim(), 'Changed');
	});

	it('preserves dates and metadata, ignores unrelated folders, and sorts newest first', async () => {
		const read = createPostReader({
			'/content/notes/2025-09-01-older.md': '---\ndate: 2025-09-01T10:00:00Z\n---\nOlder',
			'/content/notes/2026-11-06-example.md': note('Newest'),
			'/content/unrelated/2026-11-06-ignore.md': note('Ignore')
		}, true);
		const posts = await read();
		assert.deepEqual(posts.map(p => [p.slug, p.type, p.date]), [
			['example', 'note', '2026-11-06T23:30:00-05:00'],
			['older', 'note', '2025-09-01T10:00:00Z']
		]);
	});

	it('sizes every photo, keeping a size written in the post', async () => {
		const photos = (urls: string) => `---\ndate: 2026-11-06T23:30:00-05:00\nphoto:\n${urls}\n---\n`;
		const read = createPostReader({
			'/content/photos/2026-11-06-new.md': photos('  - https://example.com/a.jpg\n  - https://example.com/b.jpg'),
			'/content/photos/2026-11-05-written.md': photos('  - url: https://example.com/c.jpg\n    width: 30\n    height: 40')
		}, false, async (url) => (url.endsWith('a.jpg') ? { width: 640, height: 480 } : { width: 1, height: 1 }));
		const [fresh, written] = await read();
		assert.deepEqual(fresh.photo?.map(({ width, height }) => [width, height]), [[640, 480], [1, 1]]);
		assert.deepEqual(written.photo?.map(({ width, height }) => [width, height]), [[30, 40]]);
	});

	it('sizes pictures and videos in the words, and in saved social posts and the posts they quote', async () => {
		const saved = (name: string) => `https://files.caseyagollan.com/publishing/social/${name.repeat(64)}.png`;
		const post = (images: string[], rest = {}) => ({ version: 1, url: 'https://bsky.app/profile/a.example/post/1', platform: 'bluesky', author: { name: 'A', handle: '@a.example', url: 'https://bsky.app/profile/a.example' }, published: '2026-11-06T12:00:00Z', fetchedAt: '2026-11-06T12:00:00Z', html: '<p>Hi</p>', images: images.map((src) => ({ src, alt: '' })), ...rest });
		const snapshot = post([saved('a')], { preview: { url: 'https://example.com', title: 'T', description: '', image: saved('b') }, quote: post([saved('c')]) });
		const words = '![A [quiet] film](https://example.com/film.mov)\n\n<figure><img src="https://example.com/in.png" alt=""></figure>';
		const read = createPostReader({
			'/content/likes/2026-11-06-like.md': `---\ndate: 2026-11-06T12:00:00Z\n_micropubSocialSnapshots: ${JSON.stringify([snapshot])}\n---\n${words}`
		}, false, async () => ({ width: 4, height: 3 }));
		const [like] = await read();
		assert.deepEqual(Object.keys(like.imageSizes ?? {}).sort(), ['https://example.com/film.mov', 'https://example.com/in.png']);
		const [kept] = like.socialSnapshots ?? [];
		assert.equal(kept.images[0].width, 4);
		assert.deepEqual(kept.preview?.imageSize, { width: 4, height: 3 });
		assert.equal(kept.quote?.images[0].height, 3);
		assert.match(renderSocialSnapshotBody(kept), /<img class="social-attachment"[^>]* width="4" height="3"/);
	});

	it('carries the counts the site has for a post', async () => {
		const count = { like: 2, repost: 0, reply: 1 };
		const read = createPostReader({ '/content/notes/2026-11-06-example.md': note('Hi') }, false, undefined, undefined, async () => ({ '/2026/11/06/example/': count }));
		assert.deepEqual((await read())[0].mentionCounts, count);
	});
});
