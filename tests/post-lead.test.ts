import { describe, expect, test } from 'bun:test';
import { articleLead } from '../src/lib/post-lead';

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
