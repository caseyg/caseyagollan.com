import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cleanTelescope, editTelescope, foldedText, groupPictures, hasMarkup, picturesIn, inlineText, parseInline, parseTelescope, serializeTelescope } from '../src/lib/telescope';
import { change, dropPlace, indent, insert, link, newline, pastedAddress, picture } from '../src/lib/outline-edit';

const at = (text: string) => {
	const start = text.indexOf('|');
	const rest = text.replace('|', '');
	const end = rest.indexOf('|');
	return end < 0 ? { value: rest, start, end: start } : { value: rest.replace('|', ''), start, end };
};
const show = ({ value, start, end }: { value: string; start: number; end: number }) =>
	start === end ? `${value.slice(0, start)}|${value.slice(start)}` : `${value.slice(0, start)}|${value.slice(start, end)}|${value.slice(end)}`;

describe('telescopic text', () => {
	test('nested lines are what a line unfolds into', () => {
		const nodes = parseTelescope('- I made\n- tea.\n  - a pot of\n  - tea,\n    - green tea,\n  - outside.\n');
		expect(nodes.map((node) => node.text)).toEqual(['I made', 'tea.']);
		expect(nodes[1].children.map((node) => node.text)).toEqual(['a pot of', 'tea,', 'outside.']);
		expect(nodes[1].children[1].children[0].text).toBe('green tea,');
		expect(foldedText(nodes)).toBe('I made tea.');
	});

	test('depth is by indentation, whatever a step is', () => {
		const nodes = parseTelescope('* a\n\t* b\n\t\t* c\n    + d\n- e');
		expect(serializeTelescope(nodes)).toBe('- a\n  - b\n    - c\n    - d\n- e\n');
	});

	test('a line that is no item carries on the one above', () => {
		expect(parseTelescope('- one\n  two\n\n- three')[0].text).toBe('one two');
	});

	test('the homepage text survives being read and written', () => {
		const text = readFileSync(new URL('../src/lib/data/home-text.md', import.meta.url), 'utf8');
		expect(serializeTelescope(parseTelescope(text))).toBe(text);
		expect(cleanTelescope(text)).toBe(text);
		expect(foldedText(parseTelescope(text))).toBe("👋 Hi, I'm Casey!");
	});

	test('links and pictures inside a line', () => {
		expect(parseInline('see [the wiki](https://cag.wiki/a_(b)) and ![a cat](/media/2026/12/cat.jpg) here')).toEqual([
			{ type: 'text', text: 'see ' },
			{ type: 'link', text: 'the wiki', href: 'https://cag.wiki/a_(b)' },
			{ type: 'text', text: ' and ' },
			{ type: 'image', alt: 'a cat', src: '/media/2026/12/cat.jpg' },
			{ type: 'text', text: ' here' }
		]);
		expect(parseInline('[mail](mailto:hello@caseyagollan.com)')[0]).toEqual({ type: 'link', text: 'mail', href: 'mailto:hello@caseyagollan.com' });
		expect(inlineText('a [b](https://c.example) ![d](https://e.example/f.png)')).toBe('a b d');
	});

	test('addresses that are not allowed stay as written', () => {
		for (const text of ['[x](javascript:alert(1))', '![x](data:image/svg+xml,<svg>)', '[x](//evil.example)', '![x](javascript:1)', '🪨 * p.s. [not a link] (really)']) {
			expect(parseInline(text)).toEqual([{ type: 'text', text }]);
		}
	});

	test('one line written over where it stands', () => {
		const text = '- I made\n- tea.\n  - a pot of\n  - tea,\n    - green tea,\n';
		expect(editTelescope(text, '0', 'We made ')).toBe('- We made\n- tea.\n  - a pot of\n  - tea,\n    - green tea,\n');
		expect(editTelescope(text, '1.1.0', 'black\ntea,')).toBe('- I made\n- tea.\n  - a pot of\n  - tea,\n    - black tea,\n');
		// Emptied: a plain line goes, one that unfolds stays.
		expect(editTelescope(text, '1.0', ' ')).toBe('- I made\n- tea.\n  - tea,\n    - green tea,\n');
		expect(editTelescope(text, '1', '')).toBe(text);
		expect(editTelescope(text, '4.2', 'x')).toBe(text);
		expect(hasMarkup('a [b](https://c.example)')).toBe(true);
		expect(hasMarkup('a [b] (c)')).toBe(false);
	});

	test('kept pictures apart by whether the text shows them', () => {
		const text = '- a ![x](https://files.example/publishing/2026/12/a.png)\n- b\n  - c ![y](https://files.example/publishing/2026/12/b.png)\n';
		expect([...picturesIn(text)]).toEqual(['https://files.example/publishing/2026/12/a.png', 'https://files.example/publishing/2026/12/b.png']);
		const kept = ['a', 'c', 'd', 'b'].map((name, index) => ({ url: `https://files.example/publishing/2026/12/${name}.png`, name: `${name}.png`, added: `2026-12-0${index + 1}T00:00:00.000Z` }));
		const { used, unused } = groupPictures(kept, text);
		expect(used.map((picture) => picture.name)).toEqual(['b.png', 'a.png']);
		expect(unused.map((picture) => picture.name)).toEqual(['d.png', 'c.png']);
	});

	test('what is kept is tidy, and never empty or huge', () => {
		expect(cleanTelescope('\r\n- a  \r\n  - b\t\r\n\r\n')).toBe('- a\n  - b\n');
		expect(cleanTelescope('   \n')).toBeNull();
		expect(cleanTelescope(42)).toBeNull();
		expect(cleanTelescope(`- ${'a'.repeat(70000)}`)).toBeNull();
	});
});

describe('outline keys', () => {
	test('Enter starts the next item at the same depth', () => {
		expect(show(newline(at('- a\n  - b|')))).toBe('- a\n  - b\n  - |');
		expect(show(newline(at('- one| two')))).toBe('- one\n- | two');
	});

	test('Enter on an empty item steps it out, then clears it', () => {
		expect(show(newline(at('- a\n  - |')))).toBe('- a\n- |');
		expect(show(newline(at('- a\n- |')))).toBe('- a\n|');
	});

	test('Tab and Shift+Tab move every selected line', () => {
		expect(show(indent(at('- a\n|- b\n- c|\n- d'), 1))).toBe('- a\n  |- b\n  - c|\n- d');
		expect(show(indent(at('- a\n  - b|\n'), -1))).toBe('- a\n- b|\n');
		expect(show(indent(at('- a|'), -1))).toBe('- a|');
	});

	test('linking the selection', () => {
		expect(show(link(at('- see |the wiki| now')))).toBe('- see [the wiki](|https://|) now');
		expect(show(link(at('- see |the wiki| now'), 'https://cag.wiki'))).toBe('- see [the wiki](https://cag.wiki)| now');
		expect(show(link(at('- see |')))).toBe('- see [|](https://)');
		expect(pastedAddress(' https://cag.wiki/a ')).toBe('https://cag.wiki/a');
		expect(pastedAddress('see https://cag.wiki')).toBeNull();
	});

	test('a picture is set apart from the words around it', () => {
		expect(show(picture(at('- one|two'), '/media/a.jpg', 'A [cat]'))).toBe('- one ![A  cat](/media/a.jpg) |two');
		expect(show(picture(at('- one |'), '/media/a.jpg'))).toBe('- one ![](/media/a.jpg)|');
		expect(show(picture(at('- one\n- two\n|'), '/media/a.jpg'))).toBe('- one\n- two ![](/media/a.jpg)|\n');
	});

	test('a drop lands after the bullet and at the end of a word', () => {
		expect(dropPlace('- one\n  - second word', 7)).toBe(10);
		expect(dropPlace('- one\n  - second word', 13)).toBe(16);
		expect(dropPlace('- one\n  - second word', 17)).toBe(17);
		expect(dropPlace('- one', 99)).toBe(5);
	});

	test('the smallest change between two texts', () => {
		expect(change('- a\n- b', '- a\n  - b')).toEqual({ from: 4, to: 4, text: '  ' });
		expect(change('abc', 'ac')).toEqual({ from: 1, to: 2, text: '' });
		expect(change('aaa', 'aaaa')).toEqual({ from: 3, to: 3, text: 'a' });
		expect(insert(at('a|b|c'), 'X')).toEqual({ value: 'aXc', start: 2, end: 2 });
	});
});
