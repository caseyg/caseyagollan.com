import { describe, expect, test } from 'bun:test';
import { dropPlace } from '../src/lib/components/ui/sortable-list';
import { combineDrafts, joinTags, joinTitles } from '../src/lib/draft-combine';

describe('two drafts made one', () => {
	test('titles, tags and text go one after the other', () => {
		expect(combineDrafts(
			{ kind: 'article', fields: { name: 'Otso', category: 'apps, Writing', content: 'First.', summary: 'One.', format: 'markdown' } },
			{ kind: 'article', fields: { name: 'Ftrain', category: 'writing, web', content: 'Second.', summary: 'Two.', format: 'markdown' } }
		)).toEqual({ kind: 'article', notes: [], fields: { name: 'Otso / Ftrain', category: 'apps, Writing, web', content: 'First.\n\nSecond.', summary: 'One. Two.', format: 'markdown' } });
		expect(joinTitles('Same', 'same')).toBe('Same');
		expect(joinTitles('', 'Only')).toBe('Only');
		expect(joinTags(['#a'], ['A', ' b '])).toEqual(['a', 'b']);
	});

	test('a note and an article are an article, whichever was dropped', () => {
		const note = { kind: 'note' as const, fields: { content: 'A thought', format: 'text' } };
		const article = { kind: 'article' as const, fields: { name: 'Essay', content: 'Words', format: 'markdown' } };
		expect(combineDrafts(note, article)).toEqual({ kind: 'article', notes: [], fields: { name: 'Essay', content: 'A thought\n\nWords', format: 'markdown' } });
		expect(combineDrafts(article, note).fields.content).toBe('Words\n\nA thought');
	});

	test('photos keep their own alt text', () => {
		const { fields } = combineDrafts({ kind: 'photo', fields: { photo: ['a', 'b'], 'photo-alt': ['A'] } }, { kind: 'photo', fields: { photo: ['c'], 'photo-alt': ['C'] } });
		expect(fields.photo).toEqual(['a', 'b', 'c']);
		expect(fields['photo-alt']).toEqual(['A', '', 'C']);
	});

	test('a single value stays the first’s and is said; an empty one is filled', () => {
		const { fields, notes } = combineDrafts({ kind: 'note', fields: { slug: 'one', content: 'x' } }, { kind: 'note', fields: { slug: 'two', location: 'Here', content: 'y', 'ai-attribution': 'AIA' } });
		expect(fields).toMatchObject({ slug: 'one', location: 'Here', 'ai-attribution': 'AIA' });
		expect(notes).toEqual(['The slug stays “one”.']);
	});

	test('a second link goes in the text, and a like joined to a note keeps the words', () => {
		const two = combineDrafts({ kind: 'bookmark', fields: { 'bookmark-of': 'https://a.example', content: 'A' } }, { kind: 'bookmark', fields: { 'bookmark-of': 'https://b.example', content: 'B' } });
		expect(two.fields).toMatchObject({ 'bookmark-of': 'https://a.example', content: 'A\n\nhttps://b.example\n\nB' });
		expect(two.notes).toHaveLength(1);
		const like = combineDrafts({ kind: 'like', fields: { 'like-of': 'https://a.example' } }, { kind: 'note', fields: { content: 'Words' } });
		expect(like.kind).toBe('note');
		expect(like.fields.content).toContain('Words');
		expect(JSON.stringify(like.fields)).toContain('https://a.example');
	});
});

test('the middle of an item means onto it, its edges above and below', () => {
	const rows = [{ key: 'a', top: 0, bottom: 40 }, { key: 'b', top: 40, bottom: 80 }];
	const any = () => true;
	expect(dropPlace(rows, 5, any)).toEqual({ index: 0 });
	expect(dropPlace(rows, 20, any)).toEqual({ onto: 'a' });
	expect(dropPlace(rows, 35, any)).toEqual({ index: 1 });
	expect(dropPlace(rows, 60, any)).toEqual({ onto: 'b' });
	expect(dropPlace(rows, 100, any)).toEqual({ index: 2 });
	expect(dropPlace(rows, 25, () => false)).toEqual({ index: 1 });
});
