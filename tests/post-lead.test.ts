import { describe, expect, test } from 'bun:test';
import { articleLead } from '../src/lib/post-lead';

const article = (content: string, extra = {}) => ({ type: 'article' as const, content, contentFormat: 'markdown' as const, ...extra });

describe('articleLead', () => {
	test('a picture ending the text moves above the title and leaves the text', () => {
		const lead = articleLead(article('First.\n\nSecond.\n\n![A cart](https://files.example/cart.png)\n'));
		expect(lead.photos).toEqual([{ url: 'https://files.example/cart.png', alt: 'A cart' }]);
		expect(lead.content).toBe('First.\n\nSecond.');
	});

	test('a picture opening the text moves too', () => {
		const lead = articleLead(article('![](https://files.example/a.png)\n\nWords.'));
		expect(lead.photos).toEqual([{ url: 'https://files.example/a.png', alt: undefined }]);
		expect(lead.content).toBe('Words.');
	});

	test('a picture among the paragraphs stays where it is', () => {
		const content = 'One.\n\n![A](https://files.example/a.png)\n\nTwo.';
		expect(articleLead(article(content))).toEqual({ photos: [], content });
	});

	test('the photo property wins and the text is untouched', () => {
		const content = 'One.\n\n![A](https://files.example/a.png)';
		const photo = [{ url: 'https://files.example/p.jpg', alt: 'P' }];
		expect(articleLead(article(content, { photo }))).toEqual({ photos: photo, content });
	});

	test('other post types and HTML text are left alone', () => {
		const content = 'One.\n\n![A](https://files.example/a.png)';
		expect(articleLead({ type: 'bookmark', content, contentFormat: 'markdown' }).photos).toEqual([]);
		expect(articleLead({ type: 'article', content, contentFormat: 'html' }).photos).toEqual([]);
	});

	test('an article that is only a picture keeps it in the text', () => {
		const content = '![A](https://files.example/a.png)';
		expect(articleLead(article(content))).toEqual({ photos: [], content });
	});
});
