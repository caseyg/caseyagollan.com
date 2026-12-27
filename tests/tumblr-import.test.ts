import { describe, expect, test } from 'bun:test';
import { dropBrokenLinks, ownPageLink, bodyFormat, convertPost, decodeEscaped, exportTimestamp, fromUtc, indexMedia, NEVER_IMPORT, ownPostId, parseExportPage, parseJekyll, parseWordPress, tumblrSlug, videoUrl, withSourceTag, type WordPressItem } from '../utils/lib/tumblr';
import { likeFile } from '../utils/lib/tumblr-likes';

const page = (body: string, tags: string[] = []) => `<!DOCTYPE HTML><html><head></head><body>${body}<div id="footer"><span id="timestamp"> April 26th, 2009 1:28pm </span>${tags.map(tag => `<span class="tag">${tag}</span>`).join('')}</div></body></html>`;
const wp = (format: WordPressItem['format'], extra: Partial<WordPressItem> = {}): WordPressItem => ({ id: '577577550', status: 'publish', format, dateGmt: '2009-04-26 17:28:00', ...extra });

describe('Tumblr sources', () => {
	test('WordPress items give type, status, address and UTC date', () => {
		const xml = `<item><wp:post_date_gmt><![CDATA[2009-11-03 22:10:00]]></wp:post_date_gmt><wp:status><![CDATA[private]]></wp:status><category domain="post_format" nicename="post-format-quote"><![CDATA[Quote]]></category><wp:postmeta><wp:meta_key>tumblr_caseyagollan_id</wp:meta_key><wp:meta_value><![CDATA[72656919]]></wp:meta_value></wp:postmeta><wp:postmeta><wp:meta_key>tumblr_caseyagollan_permalink</wp:meta_key><wp:meta_value><![CDATA[http://notes.caseyagollan.com/post/72656919/a-thing]]></wp:meta_value></wp:postmeta></item>`;
		expect(parseWordPress(xml).get('72656919')).toEqual({ id: '72656919', status: 'private', format: 'quote', permalink: 'http://notes.caseyagollan.com/post/72656919/a-thing', slug: 'a-thing', dateGmt: '2009-11-03 22:10:00' });
		expect(NEVER_IMPORT.has('72656919')).toBe(true);
	});

	test('Jekyll files give the original address, slug and dated time zone', () => {
		const post = parseJekyll(`---\nlayout: post\ntitle: A project\ndate: '2010-05-06T22:06:00-04:00'\ntags:\n- books\ntumblr_url: http://caseyagollan.tumblr.com/post/577577550/a-project-to-digitally-catalog-the-13000-book\n---\n<a href="https://x.org">x</a><br/>My words`);
		expect(post).toMatchObject({ id: '577577550', slug: 'a-project-to-digitally-catalog-the-13000-book', date: '2010-05-06T22:06:00-04:00', title: 'A project' });
		expect(tumblrSlug('http://notes.caseyagollan.com/post/1')).toBeUndefined();
	});

	test('times are New York time with the offset of the day', () => {
		expect(exportTimestamp('April 26th, 2009 1:28pm')).toBe('2009-04-26T13:28:00-04:00');
		expect(exportTimestamp('December 2nd, 2009 12:05am')).toBe('2009-12-02T00:05:00-05:00');
		expect(fromUtc('2010-01-23 03:29:00')).toBe('2010-01-22T22:29:00-05:00');
	});

	test('media are found by post id, photosets in order', () => {
		expect(indexMedia(['5_1.jpg', '5_0.jpg', '6.png', 'banner.jpg']).get('5')).toEqual(['5_0.jpg', '5_1.jpg']);
	});
});

describe('converting posts', () => {
	test('a quote credit escaped twice is read as markup', () => {
		const post = convertPost('9', { page: parseExportPage(page('Words<div class="caption">&mdash; Cory (via &lt;a href="https://h.org"&gt;Heading East&lt;/a&gt;)</div>')), wordpress: wp('quote'), media: [] });
		expect(post.html).toBe('<blockquote><p>Words</p></blockquote><p>— Cory (via <a href="https://h.org">Heading East</a>)</p>');
	});

	test('a video keeps its embed address apart from the body', () => {
		const post = convertPost('8', { page: parseExportPage(page('<iframe src="https://player.vimeo.com/video/3080808"></iframe><div class="caption"><p>Sand</p></div>')), wordpress: wp('video'), media: [] });
		expect(post).toMatchObject({ folder: 'notes', embed: 'https://vimeo.com/3080808', html: '<p>Sand</p>' });
	});

	test('a video the export lost comes from the 2017 copy', () => {
		const jekyll = parseJekyll(`---\ndate: '2009-01-01T10:00:00-05:00'\ntumblr_url: http://caseyagollan.tumblr.com/post/6/x\n---\n<iframe src="https://www.youtube.com/embed/obpE_w5alGU"></iframe><p>Hi</p>`)!;
		expect(convertPost('6', { page: parseExportPage(page('<div class="caption"><p>Hi</p></div>')), wordpress: wp('video'), jekyll, media: [] }).embed).toBe('https://www.youtube.com/watch?v=obpE_w5alGU');
	});

	test('a text post of pictures only keeps them', () => {
		const jekyll = parseJekyll(`---\ndate: '2010-05-06T22:06:00-04:00'\ntumblr_url: http://caseyagollan.tumblr.com/post/7/x\n---\n<p>Old text</p>`)!;
		const post = convertPost('7', { page: parseExportPage(page('<h1></h1><p><img src="../../media/7_0.jpg"/></p>')), wordpress: wp('standard'), jekyll, media: ['7_0.jpg'] });
		expect(post.html).toBe('<p><img src="media:7_0.jpg"></p>');
	});

	test('a photo post whose picture tag was lost finds it by id and keeps its caption', () => {
		const post = convertPost('1', { page: parseExportPage(page('<a href="x"></a><div class="caption"><p>Look</p></div>', ['Books'])), wordpress: wp('image'), media: ['1.jpg'] });
		expect(post).toMatchObject({ folder: 'photos', photos: [{ file: '1.jpg', alt: '' }], html: '<p>Look</p>', tags: ['Books', 'tumblr'] });
	});

	test('a quote becomes a blockquote with its source, double escapes undone', () => {
		const post = convertPost('2', { page: parseExportPage(page('&lt;p&gt;Words &lt;em&gt;here&lt;/em&gt;&lt;/p&gt;<div class="caption">&mdash; <a href="https://a.org">Someone</a></div>')), wordpress: wp('quote'), media: [] });
		expect(post.folder).toBe('quotations');
		expect(post.html).toBe('<blockquote><p>Words <em>here</em></p></blockquote><p>— <a href="https://a.org">Someone</a></p>');
	});

	test('marks escaped twice become the marks, with or without escaped tags beside them', () => {
		expect(decodeEscaped('it &amp;ldquo;works&#x26;rdquo; &amp;amp; Q&amp;A')).toBe('it &ldquo;works&rdquo; &amp; Q&amp;A');
		expect(decodeEscaped('1 &amp;lt; 2')).toBe('1 &lt; 2');
		expect(decodeEscaped('&lt;a href="https://a.org/?b=1&amp;amp;c=2"&gt;It&amp;rsquo;s&lt;/a&gt;')).toBe('<a href="https://a.org/?b=1&c=2">It&rsquo;s</a>');
	});

	test('a link takes its commentary from the 2017 copy', () => {
		const jekyll = parseJekyll(`---\ndate: '2010-05-06T22:06:00-04:00'\ntumblr_url: http://caseyagollan.tumblr.com/post/577577550/a-project-to-digitally-catalog-the-13000-book\n---\n<a href="https://lib.org">A library</a><br/><p>Wow.</p>`)!;
		const post = convertPost('577577550', { page: parseExportPage(page('<a href=" https://lib.org ">A library</a>')), wordpress: wp('link'), jekyll, media: [] });
		expect(post).toMatchObject({ folder: 'bookmarks', bookmarkOf: 'https://lib.org', title: 'A library', html: '<p>Wow.</p>', date: '2010-05-06T22:06:00-04:00', slug: 'a-project-to-digitally-catalog-the-13000-book', original: 'http://notes.caseyagollan.com/post/577577550/a-project-to-digitally-catalog-the-13000-book' });
	});

	test('a text post with a heading is an article, without one a note', () => {
		expect(convertPost('3', { page: parseExportPage(page('<h1>Title</h1><p>Body</p>')), wordpress: wp('standard'), media: [] })).toMatchObject({ folder: 'articles', title: 'Title', html: '<p>Body</p>' });
		expect(convertPost('4', { page: parseExportPage(page('<h1></h1><p>Body</p>')), wordpress: wp('standard'), media: [] }).folder).toBe('notes');
	});

	test('old video embeds become addresses the site embeds', () => {
		expect(videoUrl('<object><param name="movie" value="http://www.youtube.com/v/dQw4w9WgXcQ&hl=en"></object>')).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
		expect(videoUrl('<iframe src="https://player.vimeo.com/video/12345?title=0"></iframe>')).toBe('https://vimeo.com/12345');
	});

	test('an audio post keeps its file', () => {
		const post = convertPost('5', { page: parseExportPage(page(`<embed type="audio/mpeg" src="../../media/5.mp3"></embed>';<div class="caption"><p>Song</p></div>`)), wordpress: wp('audio'), media: ['5.mp3'] });
		expect(post).toMatchObject({ folder: 'audio', audio: '5.mp3', html: '<p>Song</p>' });
	});

	test('footnote links name the ids the site renders, links to nowhere in the post go', () => {
		expect(dropBrokenLinks('<p>a<a href="#fn:1" id="fnref:1">1</a> <a href="#gone">b</a></p><p id="fn:1">note <a href="#fnref:1">↩</a></p>'))
			.toBe('<p>a<a href="#user-content-fn:1" id="fnref:1">1</a> b</p><p id="fn:1">note <a href="#user-content-fnref:1">↩</a></p>');
	});

	test('links whose address cannot be read keep their words only', () => {
		expect(dropBrokenLinks('<p><a href="http://">x</a> <a href="https://ok.org/">y</a> <a href="/z/">z</a> <a href=”evil.com”>e</a> <img src="http://"><img src=""></p>')).toBe('<p>x <a href="https://ok.org/">y</a> <a href="/z/">z</a> e </p>');
	});

	test('links to the old blog tag and search pages go to the site pages', () => {
		const tags = new Set(['slow web', 'armory show', 'lecture on fiction non-fiction']);
		expect(ownPageLink('http://notes.caseyagollan.com/tagged/Lecture_on_Fiction_Non-Fiction', tags)).toBe('/tags/lecture%20on%20fiction%20non-fiction/');
		expect(ownPageLink('http://notes.caseyagollan.com/tagged/slow%20web', tags)).toBe('/tags/slow%20web/');
		expect(ownPageLink('http://notes.caseyagollan.com/tagged/armory-show', tags)).toBe('/tags/armory%20show/');
		expect(ownPageLink('http://notes.caseyagollan.com/search/robert+irwin', tags)).toBe('/?q=robert%20irwin');
		expect(ownPageLink('http://notes.caseyagollan.com/tagged/Lecture_on_Fiction', tags)).toBe('/?q=lecture%20on%20fiction');
		expect(ownPageLink('http://notes.caseyagollan.com/', tags)).toBe('/');
		expect(ownPageLink('http://notes.caseyagollan.com/day/2009/01/03/', tags)).toBeUndefined();
	});

	test('links to the old blog are recognised, the source tag never doubled', () => {
		expect(ownPostId(' http://notes.caseyagollan.com/post/577577550/x ')).toBe('577577550');
		expect(ownPostId('https://example.tumblr.com/post/1')).toBeUndefined();
		expect(withSourceTag(['Tumblr', 'art'])).toEqual(['Tumblr', 'art']);
		expect(withSourceTag(['humor?', 'a/b'])).toEqual(['humor', 'a b', 'tumblr']);
		expect(decodeEscaped('a &amp; b')).toBe('a &amp; b');
		expect(bodyFormat('<p>Plain <em>words</em></p>').format).toBe('markdown');
	});
});

test('a like names the post and whose it was, and is an archive import', () => {
	const file = likeFile({ id: '99', likedAt: '2012-03-04T05:06:07-05:00', url: 'http://someone.tumblr.com/post/99/x', name: 'A [thing]', author: 'someone' })!;
	expect(file.path).toBe('likes/2012-03-04-tumblr-99.md');
	expect(file.text).toContain('like-of:\n  - https://someone.tumblr.com/post/99/x');
	expect(file.text).toContain('_pesosArchive: true');
	expect(file.text).toContain('[A \\[thing\\]](https://someone.tumblr.com/post/99/x) — someone');
	const long = likeFile({ id: '98', likedAt: '2012-03-04T05:06:07-05:00', url: 'https://b.tumblr.com/post/98', text: 'word '.repeat(40) + 'end' })!;
	expect(long.text).toMatch(/\[(word ){26}word…\]/);
});
