import { describe, expect, test } from 'bun:test';
import { captionMarkdown } from '../src/lib/caption-markdown';
import { renderContent } from '../src/lib/utils/renderContent';

describe('Markdown in a figure’s caption', () => {
	test('links, emphasis and code are read', () => {
		expect(captionMarkdown('[The Hound of the Baskervilles (1939)](https://www.imdb.com/title/tt0031448/mediaviewer/rm924027393/)'))
			.toBe('<a href="https://www.imdb.com/title/tt0031448/mediaviewer/rm924027393/">The Hound of the Baskervilles (1939)</a>');
		expect(captionMarkdown('A *still* from **the film**, `1939`.')).toBe('A <em>still</em> from <strong>the film</strong>, <code>1939</code>.');
	});

	test('HTML already there and plain words stay as they are', () => {
		const html = 'The <a href="/library/">recently acquired shelves</a>, by <em>year</em> &amp; shelf.';
		expect(captionMarkdown(html)).toBe(html);
		expect(captionMarkdown('5 * 3 * 2 is 30')).toBe('5 * 3 * 2 is 30');
		expect(captionMarkdown('')).toBe('');
	});

	test('a post’s caption written in Markdown is rendered', () => {
		const html = renderContent('Before.\n\n<figure><img src="/a.png" alt="A note"><figcaption>[The Hound](https://example.com/hound/) in *1939*</figcaption></figure>\n\nAfter.');
		expect(html).toContain('<figcaption><a href="https://example.com/hound/">The Hound</a> in <em>1939</em></figcaption>');
	});

	test('a caption can’t carry a script address', () => {
		const html = renderContent('<figure><img src="/a.png" alt=""><figcaption>[x](javascript:alert(1))</figcaption></figure>');
		expect(html).not.toContain('javascript:');
	});
});
