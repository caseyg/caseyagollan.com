import { describe, it } from 'node:test';
import { strict as assert } from 'node:assert';
import { createPostReader } from '../src/lib/server/build-posts';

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

	it('sizes each post\'s first photo, keeping a size written in the post', async () => {
		const photos = (urls: string) => `---\ndate: 2026-11-06T23:30:00-05:00\nphoto:\n${urls}\n---\n`;
		const read = createPostReader({
			'/content/photos/2026-11-06-new.md': photos('  - https://example.com/a.jpg\n  - https://example.com/b.jpg'),
			'/content/photos/2026-11-05-written.md': photos('  - url: https://example.com/c.jpg\n    width: 30\n    height: 40')
		}, false, async (url) => (url.endsWith('a.jpg') ? { width: 640, height: 480 } : { width: 1, height: 1 }));
		const [fresh, written] = await read();
		assert.deepEqual(fresh.photo?.map(({ width, height }) => [width, height]), [[640, 480], [undefined, undefined]]);
		assert.deepEqual(written.photo?.map(({ width, height }) => [width, height]), [[30, 40]]);
	});
});
