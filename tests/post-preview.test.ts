import { describe, expect, test } from 'bun:test';
import { postPreview } from '../src/lib/post-preview';

describe('postPreview', () => {
	test('leaves pictures out, alt text and captions included', () => {
		expect(postPreview('![Line drawing of a grocery cart](https://files.example/cart.png)\n\nIn yesterday\'s meeting the topic came up.')).toBe('In yesterday\'s meeting the topic came up.');
		expect(postPreview('<figure class="align-right"><img src="/a.png" alt="A cart"><figcaption>A <em>cart</em>.</figcaption></figure>\n\nWords after.')).toBe('Words after.');
		expect(postPreview('Before [![badge \\[x\\]](/b.png)](https://example.com) after.')).toBe('Before after.');
	});

	test('keeps the words of links, emphasis, headings and code', () => {
		expect(postPreview('## A heading\n\nSome **bold**, _italic_ and a [link](https://example.com) with `code`.')).toBe('A heading Some bold, italic and a link with code.');
	});

	test('cuts long text short', () => {
		expect(postPreview('word '.repeat(100), 20)).toBe('word word word word...');
	});
});
