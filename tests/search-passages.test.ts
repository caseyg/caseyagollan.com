import { expect, test } from 'bun:test';
import { bestHref, firstPassages, headingIds, searchPassages, type FoundPage } from '../src/lib/search-passages';

const filler = (count: number) => Array.from({ length: count }, (_, i) => `w${i}`).join(' ');

/** A page as Pagefind hands it over once `term` is searched for. */
function found(content: string, term: string, extra: Partial<FoundPage> = {}): FoundPage {
	const words = content.split(/\s+/);
	return {
		url: '/2026/12/06/fonts/',
		meta: { title: 'Fonts' },
		content,
		weighted_locations: words.flatMap((word, location) => (word.toLowerCase().includes(term) ? [{ location, balanced_score: 1 }] : [])),
		...extra
	};
}
const text = (passage: { parts: { text: string }[] }) => passage.parts.map((part) => part.text).join('');
const marked = (passage: { parts: { text: string; match: boolean }[] }) => passage.parts.filter((part) => part.match).map((part) => part.text);

test('every match is in one passage, in reading order, with none repeated', () => {
	const page = found(`Anthropic starts. ${filler(50)} Anthropic does not use "Anthropic Mono" here. ${filler(80)} and anthropic ends`, 'anthropic');
	const passages = searchPassages(page);
	expect(passages.map(marked)).toEqual([['Anthropic'], ['Anthropic', '"Anthropic'], ['anthropic']]);
	for (const passage of passages) expect(page.content).toContain(text(passage));
	expect(passages.map((passage) => [!!passage.cutBefore, !!passage.cutAfter])).toEqual([[false, true], [true, true], [true, false]]);
	expect(passages.every((passage) => text(passage).split(' ').length <= 30)).toBe(true);
});

test('a passage opens the page at its words, within their own sentence', () => {
	const [passage] = searchPassages(found(`${filler(20)} before. We asked why Anthropic does not, really. After this`, 'anthropic'));
	expect(passage.href).toBe('/2026/12/06/fonts/#:~:text=We%20asked%20why-,Anthropic,-does%20not%2C%20really');
});

test('a match beside a quote mark is marked with the words around it, and each match of a passage is marked', () => {
	const [passage] = searchPassages(found('They use "Anthropic Mono" here. So Anthropic says.', 'anthropic'));
	expect(passage.href).toBe('/2026/12/06/fonts/#:~:text=They%20use%20%22Anthropic%20Mono%22%20here&text=So-,Anthropic,-says');
});

test('a title leads to its best passage, or to the top when only the title matched', () => {
	const page = found(`One font. ${filler(40)} font and font again`, 'font');
	const passages = searchPassages(page);
	expect(bestHref(page, passages)).toBe(passages[1].href);
	const titled = found('Fonts. Some words.', 'font', { anchors: [{ element: 'h1', id: 'a', text: 'Fonts', location: 0 }] });
	expect(bestHref(titled, searchPassages(titled))).toBe(titled.url);
	expect(bestHref(page, [])).toBe(page.url);
});

test('passages stay under their heading, and use its id only where the page has it', () => {
	const content = `Fonts. Intro font words. Licences. A font here. Owners. Another font there.`;
	const passages = searchPassages(found(content, 'font', { anchors: [
		{ element: 'h1', id: 'search-heading-1', text: 'Fonts', location: 0 },
		{ element: 'h2', id: 'search-heading-2', text: 'Licences', location: 4 },
		{ element: 'h2', id: 'owners', text: 'Owners', location: 8 },
		{ element: 'img', id: 'picture', location: 9 }
	] }));
	expect(passages.map((passage) => [passage.section, text(passage)])).toEqual([[undefined, 'Intro font words.'], ['Licences', 'A font here.'], ['Owners', 'Another font there.']]);
	expect(passages[1].href).toStartWith('/2026/12/06/fonts/#:~:text=');
	expect(passages[2].href).toStartWith('/2026/12/06/fonts/#owners:~:text=');
});

test('a match in a heading alone shows how its text begins; one in the title alone, how the page does', () => {
	const anchors = [{ element: 'h1', id: 'a', text: 'Fonts', location: 0 }, { element: 'h2', id: 'b', text: 'Licences', location: 3 }];
	const page = { anchors };
	expect(searchPassages(found('Fonts. Some words. Licences. More words.', 'licence', page)).map((p) => [p.section, text(p)])).toEqual([['Licences', 'More words.']]);
	expect(searchPassages(found('Fonts. Some words. Licences. More words.', 'font', page)).map((p) => [p.section, text(p)])).toEqual([[undefined, 'Some words.']]);
});

test('nothing searched for gives no passages', () => {
	expect(searchPassages({ url: '/', meta: {}, content: 'Some words', weighted_locations: [] })).toEqual([]);
});

test('words of a language written without spaces are counted by their zero-width spaces', () => {
	const [passage] = searchPassages({ url: '/', meta: {}, content: '東京タワー', raw_content: '東京\u200Bタワー', weighted_locations: [{ location: 1, balanced_score: 1 }] });
	expect(text(passage)).toBe('東京タワー');
	expect(marked(passage)).toEqual(['タワー']);
});

test('a page with many passages shows its best first, in reading order, and never holds back just one', () => {
	const at = (count: number) => Array.from({ length: count }, (_, i) => ({ href: `#${i}`, parts: [], score: i === 7 || i === 2 ? 9 : 1 }));
	expect(firstPassages(at(6))).toHaveLength(6);
	expect(firstPassages(at(9)).map((passage) => passage.href)).toEqual(['#0', '#1', '#2', '#3', '#7']);
});

test('headings without an id get one for the index', () => {
	expect(headingIds('<h2>One</h2><h3 class="x">Two</h3><h2 id="three">Three</h2><hr><header>')).toBe('<h2 id="search-heading-1">One</h2><h3 id="search-heading-2" class="x">Two</h3><h2 id="three">Three</h2><hr><header>');
});
