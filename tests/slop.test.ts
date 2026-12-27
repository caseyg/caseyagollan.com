import { describe, expect, test } from 'bun:test';
import type { Post } from '../src/lib/posts-types';
import { slopIndex } from '../src/lib/server/slop';
import { authorCounts, filterSlop, levelCounts, readChoice, slopAuthor, UNNAMED, withPreAi, writeChoice, type SlopChoice } from '../src/lib/slop';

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
const choice = (some: Partial<SlopChoice> = {}): SlopChoice => ({ levels: [], providers: [], models: [], ...some });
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

	test('a name is parted into its provider and its model', () => {
		expect(slopAuthor('Claude Opus 5.5')).toEqual({ provider: 'Anthropic', model: 'Claude Opus 5.5' });
		expect(slopAuthor('OpenAI Codex')).toEqual({ provider: 'OpenAI', model: 'OpenAI Codex' });
		expect(slopAuthor('Google Translate')).toEqual({ provider: 'Google', model: 'Google Translate' });
		expect(slopAuthor('Claude')).toEqual({ provider: 'Anthropic', model: UNNAMED });
		expect(slopAuthor('OpenAI')).toEqual({ provider: 'OpenAI', model: UNNAMED });
		expect(slopAuthor('Homemade 1')).toEqual({ provider: UNNAMED, model: 'Homemade 1' });
	});

	test('choices in a row add up, and the rows narrow each other', () => {
		expect(slugs(filterSlop(items, choice({ levels: ['some', 'none'] })))).toEqual(['stated', 'both', 'human']);
		expect(slugs(filterSlop(items, choice({ models: ['Claude Opus 5.5'] })))).toEqual(['stated', 'both']);
		expect(slugs(filterSlop(items, choice({ providers: ['openai'] })))).toEqual(['both', 'marked']);
		expect(slugs(filterSlop(items, choice({ levels: ['slop'], models: ['gpt-5.5', UNNAMED] })))).toEqual(['slop', 'marked']);
		// "both" has an Anthropic model and GPT-5.5, but no Anthropic GPT-5.5.
		expect(filterSlop(items, choice({ providers: ['Anthropic'], models: ['GPT-5.5'] }))).toEqual([]);
	});

	test('counts follow the other rows, in places that stay put', () => {
		expect(levelCounts(items, choice())).toEqual([['none', 1], ['some', 2], ['mostly', 0], ['slop', 2], ['pre', 0]]);
		expect(levelCounts(items, choice({ providers: ['OpenAI'] }))).toEqual([['none', 0], ['some', 1], ['mostly', 0], ['slop', 1], ['pre', 0]]);
		expect(authorCounts(items, 'providers', choice())).toEqual([['Anthropic', 2], ['OpenAI', 2], [UNNAMED, 1]]);
		expect(authorCounts(items, 'models', choice({ levels: ['slop'] }))).toEqual([['Claude Opus 5.5', 0], ['GPT-5.5', 1], [UNNAMED, 1]]);
		expect(authorCounts(items, 'models', choice({ providers: ['Anthropic'] }))).toEqual([['Claude Opus 5.5', 2], ['GPT-5.5', 0], [UNNAMED, 0]]);
	});

	test('posts from before ChatGPT are pre-AI by date, unless they say otherwise', () => {
		const line = (key: string, date: string) => ({ key, href: key, kind: 'note', title: key, date });
		const markov = { ...line('markov', '2012-07-08'), level: 'slop' as const, models: ['Markov'] };
		const list = withPreAi([markov], [line('after', '2022-11-30'), line('before', '2022-11-29'), line('markov', '2012-07-08'), line('oldest', '2009-01-01')]);
		expect(list.map((item) => [item.key, item.level])).toEqual([['before', 'pre'], ['markov', 'slop'], ['oldest', 'pre']]);
		expect(slugs(filterSlop(list, choice({ levels: ['pre'] })))).toEqual(['before', 'oldest']);
		expect(authorCounts(list, 'models', choice())).toEqual([['Markov', 1]]);
	});

	test('the choice goes into the address and back', () => {
		const params = new URLSearchParams('owner=demo&level=nonsense');
		const chosen = choice({ levels: ['slop'], providers: ['Anthropic'], models: ['Claude Opus 5.5'] });
		writeChoice(params, chosen);
		expect(params.toString()).toBe('owner=demo&level=slop&provider=Anthropic&model=Claude+Opus+5.5');
		expect(readChoice(params)).toEqual(chosen);
		expect(readChoice(new URLSearchParams('level=nonsense')).levels).toEqual([]);
	});
});
