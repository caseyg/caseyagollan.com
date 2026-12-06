import { describe, expect, test } from 'bun:test';
import { altInText, articleLead, pageLead, sameImage } from '../src/lib/post-lead';

const photo = [{ url: 'https://files.example/p.jpg', alt: 'P' }];

describe('articleLead', () => {
	test('an article leads with its photo property', () => {
		expect(articleLead({ type: 'article', photo })).toEqual(photo);
	});

	test('featured comes before photo', () => {
		expect(articleLead({ type: 'article', photo, properties: { featured: ['https://files.example/f.jpg'] } })).toEqual([{ url: 'https://files.example/f.jpg' }]);
		expect(articleLead({ type: 'article', properties: { featured: [{ value: 'https://files.example/f.jpg', alt: 'F' }] } })).toEqual([{ url: 'https://files.example/f.jpg', alt: 'F' }]);
	});

	test('an article without either has none, and other post types never do', () => {
		expect(articleLead({ type: 'article' })).toEqual([]);
		expect(articleLead({ type: 'photo', photo })).toEqual([]);
	});
});

describe('a main picture chosen from the text', () => {
	const url = 'https://files.example/f.jpg';
	const content = `Words.\n\n![A harbour at dusk](${url})\n\nMore words.`;
	const post = { type: 'article' as const, content, properties: { featured: [url] } };

	test('borrows the alt text the text gives it', () => {
		expect(articleLead(post)).toEqual([{ url, alt: 'A harbour at dusk' }]);
		expect(articleLead({ ...post, content: `<figure><img src="${url}" alt="Dusk &amp; boats"><figcaption>x</figcaption></figure>` })).toEqual([{ url, alt: 'Dusk & boats' }]);
		expect(altInText('![a \\[b\\]](/media/x.png)', 'https://caseyagollan.com/media/x.png')).toBe('a [b]');
	});

	test('is not shown twice on the article page', () => {
		expect(pageLead(post)).toEqual({ above: [], within: [{ url, alt: 'A harbour at dusk' }] });
		expect(pageLead({ ...post, content: 'No pictures here.' })).toEqual({ above: [{ url }], within: [] });
		// A longer address that only starts the same is another picture.
		expect(pageLead({ ...post, content: `![x](${url}.webp)` }).above).toEqual([{ url }]);
	});

	test('sameImage sees through the site\'s own origin', () => {
		expect(sameImage('/media/x.png', 'https://caseyagollan.com/media/x.png')).toBe(true);
		expect(sameImage('/media/x.png', '/media/y.png')).toBe(false);
		expect(sameImage('', '')).toBe(false);
	});
});
