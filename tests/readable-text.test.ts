import { expect, test } from 'bun:test';
import { fromHtml } from 'hast-util-from-html';
import { readableText, typedBullet } from '../src/lib/server/publishing/readable-text';
import { publicationForPost } from '../src/lib/server/publishing/publication';
import { renderTemplate, DEFAULT_TEMPLATE } from '../src/lib/syndication-template';
import { characterCount } from '../src/lib/social-text';
import type { Post } from '../src/lib/posts-types';

const read = (html: string, options = {}) => readableText(fromHtml(html, { fragment: true }), options);
const note = (content: string, extra: Partial<Post> = {}): Post => ({ slug: 'hello', type: 'note', date: '2026-12-03T11:00:00-05:00', content, contentFormat: 'markdown', filePath: 'notes/hello.md', ...extra });

test('paragraphs stand apart and a list keeps its marks, one item a line', () => {
	expect(read('<p>Three ways:</p>\n<ul>\n<li>one</li>\n<li>two</li>\n</ul>\n<p>After.</p>')).toBe('Three ways:\n\n- one\n- two\n\nAfter.');
	expect(read('<ul><li>one</li></ul>', { bullet: '*' })).toBe('* one');
});

test('numbered lists count from where they start, and lists inside lists sit under their item', () => {
	expect(read('<ol start="3"><li>three</li><li>four</li></ol>')).toBe('3. three\n4. four');
	expect(read('<ul><li>fruit<ul><li>apple</li><li>pear</li></ul></li><li>bread</li></ul>')).toBe('- fruit\n  - apple\n  - pear\n- bread');
	expect(read('<ul><li><p>loose</p></li><li><p>items</p></li></ul>')).toBe('- loose\n- items');
	expect(read('<ol><li>first<br>second line</li></ol>')).toBe('1. first\n   second line');
});

test('task lists show their boxes', () => {
	expect(read('<ul><li><input type="checkbox" checked disabled> done</li><li><input type="checkbox" disabled> to do</li></ul>')).toBe('- [x] done\n- [ ] to do');
});

test('quotes are marked on every line, through their paragraphs and lists', () => {
	expect(read('<blockquote><p>one</p><p>two</p></blockquote>')).toBe('> one\n>\n> two');
	expect(read('<blockquote><ul><li>a</li><li>b</li></ul></blockquote>')).toBe('> - a\n> - b');
	expect(read('<blockquote><p>outer</p><blockquote><p>inner</p></blockquote></blockquote>')).toBe('> outer\n>\n> > inner');
});

test('bold, italics, headings and links go out as their words; code and struck text keep their marks', () => {
	expect(read('<h2>Title</h2><p>Some <strong>bold</strong>, <em>soft</em> and <a href="https://example.com/x">linked</a> words.</p>')).toBe('Title\n\nSome bold, soft and linked words.');
	expect(read('<p>Run <code>bun test</code>, <del>not npm</del>.</p>')).toBe('Run `bun test`, ~~not npm~~.');
});

test('code blocks keep their lines and indents; rules and tables stay readable', () => {
	expect(read('<pre><code>if (x) {\n  go();\n}\n</code></pre>')).toBe('if (x) {\n  go();\n}');
	expect(read('<p>a</p><hr><p>b</p>')).toBe('a\n\n---\n\nb');
	expect(read('<table><thead><tr><th>Name</th><th>Size</th></tr></thead><tbody><tr><td>a</td><td>1</td></tr></tbody></table>')).toBe('Name | Size\na | 1');
});

test('line breaks typed in the HTML are spaces, <br> breaks a line, and scripts say nothing', () => {
	expect(read('<p>one\ntwo<br>three</p><script>bad()</script>')).toBe('one two\nthree');
});

test('links are reported in order', () => {
	const links: string[] = [];
	read('<p><a href="https://a.example/">a</a></p><ul><li><a href="https://b.example/">b</a></li></ul>', { onLink: (href: string) => links.push(href) });
	expect(links).toEqual(['https://a.example/', 'https://b.example/']);
});

test('the bullet a post was typed with is found, not a rule or emphasis', () => {
	expect(typedBullet('Intro\n\n* one\n* two')).toBe('*');
	expect(typedBullet('> - quoted item')).toBe('-');
	expect(typedBullet('*emphasis* first\n\n---\n\n* * *\n\n+ plus')).toBe('+');
	expect(typedBullet('No list here')).toBeUndefined();
});

test('a Markdown post becomes a copy with its own list marks, within each network', async () => {
	const body = 'How do you deal with mentions?\n\n* post them everywhere\n* remove them\n* adapt them to each site';
	const publication = await publicationForPost(note(body));
	expect(publication.text).toBe(body);
	expect((await publicationForPost(note(body.replaceAll('* ', '- ')))).text).toBe(body.replaceAll('* ', '- '));
	const long = await publicationForPost(note(`Things:\n\n${Array.from({ length: 30 }, (_, i) => `- item number ${i + 1} on the list`).join('\n')}`));
	for (const [service, limit] of [['bluesky', 300], ['mastodon', 500]] as const) {
		const copy = renderTemplate(DEFAULT_TEMPLATE, { text: long.text, link: long.url }, service)!;
		expect(characterCount(copy, service)).toBeLessThanOrEqual(limit);
		expect(copy).toStartWith('Things:\n\n- item number 1 on the list\n- item number 2');
		expect(copy).toEndWith(`…\n\n${long.url}`);
	}
});

test('a template keeps the indents of the text it carries', () => {
	const text = '- fruit\n  - apple\n- bread';
	expect(renderTemplate('{title}\n\n  {text}  \n\n{more}', { title: 'List', text, link: 'https://caseyagollan.com/x/' }, 'bluesky')).toBe(`List\n\n${text}`);
});
