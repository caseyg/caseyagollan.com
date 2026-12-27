import { describe, expect, test } from 'bun:test';
import { ownPassages, textFragment, type PassageKind } from '../src/lib/passages';
import { gatherPassages } from '../src/lib/server/passages';
import type { Post } from '../src/lib/posts-types';
import type { SocialSnapshot } from '../src/lib/social-snapshots';

const post = (content: string, more: Partial<Post> = {}): Post => ({ slug: 's', type: 'note', date: '2026-12-01T10:00:00-05:00', content, filePath: 'notes/s.md', ...more });
const read = (kind: PassageKind, content: string, more: Partial<Post> = {}) => gatherPassages([post(content, more)])[kind].flatMap((group) => group.passages.map((passage) => passage.text));
const snapshot = (html: string, more: Partial<SocialSnapshot> = {}): SocialSnapshot => ({ version: 1, url: 'https://example.com/1', platform: 'mastodon', author: { name: 'Ana', handle: '@ana@example.com', url: 'https://example.com/@ana' }, published: '2026-12-01T00:00:00Z', fetchedAt: '2026-12-01T00:00:00Z', html, images: [], ...more });

describe('quotes', () => {
	test('lifts straight and curly quotes with their marks, and leaves inches, code and addresses', () => {
		expect(read('quotes', 'A "small" and “curly one” on a 5" and 7" screen, `"code"` and [“linked”](https://example.com/?q="x").')).toEqual(['"small"', '“curly one”', '“linked”']);
	});
	test('a blockquote is one passage, with the quotes inside it', () => {
		const [group] = gatherPassages([post('Before\n\n> One "two"\n>\n> Three\n\nAfter')]).quotes;
		expect(group.passages).toEqual([{ text: 'One "two"\n\nThree', block: true }]);
	});
	test('scarequotes have two or more marks at both ends', () => {
		expect(read('scarequotes', 'People overrate ""Moments"" and “““vibes””” but not "this" or “I said “hello””.')).toEqual(['""Moments""', '“““vibes”””']);
	});
	test('reads titles that are Casey’s, not those of a page a bookmark names', () => {
		expect(read('quotes', '', { type: 'article', title: 'On "Paper"' })).toEqual(['"Paper"']);
		expect(read('quotes', '', { type: 'bookmark', title: 'On "Paper"' })).toEqual([]);
	});
});

describe('questions', () => {
	test('lifts whole sentences', () => {
		expect(read('questions', 'Hello. Is this a question?? Yes! https://example.com/?q=1 is not.\nWhat about this?!')).toEqual(['Is this a question??', 'What about this?!']);
	});
	test('a question inside a longer sentence stands alone', () => {
		expect(read('questions', "That's a good idea, even (or especially?) to everyone. I was given a “what should you be?” test.")).toEqual(['(or especially?)', '“what should you be?”']);
	});
	test('leaves a bullet and half a quotation behind', () => {
		expect(read('questions', 'They said “What now? Nothing.”\n– Stuck on a blank page?')).toEqual(['What now?', 'Stuck on a blank page?']);
	});
	test('leaves half a bracket behind, and keeps a doubted sentence whole', () => {
		expect(read('questions', 'For various reasons ("surrender"? just following orders?) I stopped.')).toEqual(['"surrender"?', 'just following orders?']);
		expect(read('questions', 'I love(??) this song.')).toEqual(['I love(??) this song.']);
	});
});

test('parentheticals are whole, nested ones inside, without plurals, letters and numbers', () => {
	expect(read('parentheticals', 'Some (many (most)) book(s) from (2019), (a) one ((but why??)) :)')).toEqual(['(many (most))', '((but why??))']);
});

test('an aside keeps every layer of its brackets, over paragraphs and with one missing', () => {
	expect(read('parentheticals', 'So ((test)) and (((deeper))), (one over)), ((one short).')).toEqual(['((test))', '(((deeper)))', '(one over))', '((one short)']);
	expect(read('parentheticals', '((And a first part\n\nwhich is (literally!) going on))\n\nthen (more)')).toEqual(['((And a first part\n\nwhich is (literally!) going on))', '(more)']);
	expect(read('parentheticals', 'Sad :( but (fine)')).toEqual(['(fine)']);
});

describe('all caps', () => {
	test('keeps shouted words and leaves acronyms', () => {
		expect(read('allcaps', 'You must see it, you must. You MUST read HTML by AI in NYC about JSON.')).toEqual(['MUST']);
		expect(read('allcaps', 'The place for art. (THERE IS NO IDEAL PLACE FOR ART) and SO GOOD!! so, good, @NOPE #YES')).toEqual(['THERE IS NO IDEAL PLACE FOR ART', 'SO GOOD!!']);
		expect(read('allcaps', 'REFUSING to')).toEqual(['REFUSING']);
	});
});

test('other people’s saved posts are named, read once, and left out of Casey’s own', () => {
	const like = (slug: string, saved: SocialSnapshot) => post('', { slug, type: 'like', socialSnapshots: [saved] });
	const groups = gatherPassages([post('My "own" and <ai by="Claude">an "AI’s"</ai>'), like('a', snapshot('<p>Their "words"</p>')), like('b', snapshot('<p>Their "words"</p>')), like('c', snapshot('<p>"hidden"</p>', { url: 'https://example.com/2', warning: 'spoiler' }))]).quotes;
	expect(groups.map(({ from, passages }) => [from, passages])).toEqual([[undefined, [{ text: '"own"' }, { text: '"AI’s"', ai: 'Claude' }]], ['Ana', [{ text: '"words"' }]]]);
	expect(ownPassages(groups).flatMap((group) => group.passages.map((passage) => passage.text))).toEqual(['"own"']);
});

test('a block saved on Are.na is not Casey’s own words', () => {
	const groups = gatherPassages([post('Really?', { type: 'bookmark', properties: { 'pesos-source': ['arena:block:1'] } })]).questions;
	expect(groups[0].from).toBe('Are.na');
	expect(ownPassages(groups)).toEqual([]);
});

test('a passage’s address names its words, by its ends when it is long', () => {
	expect(textFragment({ text: '"small-ish, thing"' })).toBe('#:~:text=%22small%2Dish%2C%20thing%22');
	expect(textFragment({ text: 'one two three four five six seven\neight nine' })).toBe('#:~:text=one%20two%20three%20four%20five%20six,eight%20nine');
	expect(textFragment({ text: 'one two three four five six seven…' })).toBe('#:~:text=one%20two%20three%20four%20five%20six');
});

test('a passage whose words are elsewhere on its page, in any case, takes the words beside it along', () => {
	const only = (kind: PassageKind, content: string) => gatherPassages([post(content)])[kind][0].passages;
	expect(only('allcaps', 'You can trust me. Really, trust me.\n\nI said TRUST ME now.')).toEqual([{ text: 'TRUST ME', before: 'said' }]);
	expect(only('allcaps', 'You can trust me. So trust me.\n\nTRUST ME now.')).toEqual([{ text: 'TRUST ME', after: 'now.' }]);
	expect(only('allcaps', 'You can trust him.\n\nI said TRUST ME.')).toEqual([{ text: 'TRUST ME' }]);
	expect(only('parentheticals', 'See `code` (so there) and (so there).')).toEqual([{ text: '(so there)', after: 'and' }, { text: '(so there)', before: 'and' }]);
	expect(textFragment({ text: 'TRUST ME', before: 'I said' })).toBe('#:~:text=I%20said-,TRUST%20ME');
	expect(textFragment({ text: 'TRUST ME', after: 'well-now' })).toBe('#:~:text=TRUST%20ME,-well%2Dnow');
});
