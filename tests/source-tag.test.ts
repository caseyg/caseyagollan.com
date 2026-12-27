import { expect, test } from 'bun:test';
import { sourceTags, withoutSourceTags, withSourceTags } from '../src/lib/source-tag';
import { tagSource } from '../src/lib/server/source-tag-markdown';
import { parsePost } from '../src/lib/server/parse-post';
import { publicationRevision } from '../src/lib/server/publishing/publication';

test('a source id names its network, and one it does not know names none', () => {
	expect(sourceTags(['at://did:plc:a/app.bsky.feed.like/1', 'mastodon:post:2'])).toEqual(['bluesky', 'mastodon']);
	expect(sourceTags('arena:block:3')).toEqual(['arena']);
	expect(sourceTags(['readwise:1', 4])).toEqual([]);
	expect(sourceTags(undefined)).toEqual([]);
});

test('source tags follow the post’s own and are never doubled', () => {
	expect(withSourceTags(['g9x'], ['twitter:1'])).toEqual(['g9x', 'twitter']);
	expect(withSourceTags(['Bluesky'], ['at://a/b/c'])).toEqual(['Bluesky']);
	expect(withoutSourceTags(['g9x', 'twitter'], ['twitter:1'])).toEqual(['g9x']);
	expect(withoutSourceTags(['twitter'], ['twitter:1'])).toBeUndefined();
	// Casey's own tag on a post written here is a tag like any other.
	expect(withoutSourceTags(['bluesky'], undefined)).toEqual(['bluesky']);
});

test('tagging writes only the category lines, and is not an edit that delivers the post again', async () => {
	const files = [
		'---\ndate: 2026-01-02T03:04:05-05:00\npesos-source:\n  - mastodon:like:1\nlike-of:\n  - https://a.example/@b/1\n---\n',
		'---\ndate: 2026-01-02T03:04:05-05:00\ncategory:\n  - g9x\npesos-source:\n  - twitter:1\ntitle: "Odd:  spacing"   # kept\n---\nWords\n'
	];
	const tagged = files.map((file) => tagSource(file)!);
	expect(tagged[0]).toContain('category:\n  - mastodon\n---');
	expect(tagged[1]).toContain('category:\n  - g9x\n  - twitter\npesos-source:');
	expect(tagged[1]).toContain('title: "Odd:  spacing"   # kept');
	for (const [i, file] of files.entries()) {
		const revision = (markdown: string) => publicationRevision(parsePost(markdown, 'notes', '2026-01-02-a.md'));
		expect(await revision(tagged[i])).toBe(await revision(file));
		expect(tagSource(tagged[i])).toBeNull();
	}
	expect(tagSource('---\ndate: 2026-01-02\n---\nWritten here')).toBeNull();
});
