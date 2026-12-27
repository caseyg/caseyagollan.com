import { describe, expect, test } from 'bun:test';
import type { Post } from '../src/lib/posts-types';
import { slopIndex } from '../src/lib/server/slop';
import { filterSlop, levelCounts, modelCounts, readChoice, UNNAMED, writeChoice } from '../src/lib/slop';

const post = (slug: string, content: string, stated?: string): Post => ({
	slug, title: slug, date: '2026-12-01T12:00:00-05:00', type: 'article', content, contentFormat: 'markdown',
	...(stated ? { properties: { 'ai-attribution': [stated] } } : {})
}) as unknown as Post;

const items = slopIndex([
	post('slop', 'All of it.', 'AIA EAI v1.0'),
	post('stated', 'Mine, with help.', 'AIA Ph Se Hin R Claude Opus 5.5 v1.0'),
	post('both', 'Mine mostly, <ai by="claude opus 5.5">not this</ai> or <ai by="GPT-5.5">this</ai>.', 'AIA Ph v1.0'),
	post('marked', '<ai by="GPT-5.5">Every word here.</ai>'),
	post('human', 'Mine.', 'AIA Eh v1.0'),
	post('silent', 'Says nothing about AI.'),
	post('code', 'Write `<ai by="GPT-5.5">` around it.')
]);
const slugs = (list: typeof items) => list.map((item) => item.title);

describe('slop levels', () => {
	test('only posts that say so are listed, by statement or marks', () => {
		expect(items.map((item) => [item.title, item.level, item.models])).toEqual([
			['slop', 'slop', []],
			['stated', 'some', ['Claude Opus 5.5']],
			['both', 'some', ['claude opus 5.5', 'GPT-5.5']],
			['marked', 'slop', ['GPT-5.5']],
			['human', 'none', []]
		]);
	});

	test('choices in a row add up, and the rows narrow each other', () => {
		expect(slugs(filterSlop(items, { levels: ['some', 'none'], models: [] }))).toEqual(['stated', 'both', 'human']);
		expect(slugs(filterSlop(items, { levels: [], models: ['Claude Opus 5.5'] }))).toEqual(['stated', 'both']);
		expect(slugs(filterSlop(items, { levels: ['slop'], models: ['gpt-5.5', UNNAMED] }))).toEqual(['slop', 'marked']);
	});

	test('counts follow the other row, in places that stay put', () => {
		expect(levelCounts(items)).toEqual([['none', 1], ['some', 2], ['mostly', 0], ['slop', 2]]);
		expect(levelCounts(items, ['GPT-5.5'])).toEqual([['none', 0], ['some', 1], ['mostly', 0], ['slop', 1]]);
		expect(modelCounts(items)).toEqual([['Claude Opus 5.5', 2], ['GPT-5.5', 2], [UNNAMED, 1]]);
		expect(modelCounts(items, ['slop'])).toEqual([['Claude Opus 5.5', 0], ['GPT-5.5', 1], [UNNAMED, 1]]);
	});

	test('the choice goes into the address and back', () => {
		const params = new URLSearchParams('owner=demo&level=nonsense');
		writeChoice(params, { levels: ['slop'], models: ['Claude Opus 5.5'] });
		expect(params.toString()).toBe('owner=demo&level=slop&model=Claude+Opus+5.5');
		expect(readChoice(params)).toEqual({ levels: ['slop'], models: ['Claude Opus 5.5'] });
		expect(readChoice(new URLSearchParams('level=nonsense')).levels).toEqual([]);
	});
});
