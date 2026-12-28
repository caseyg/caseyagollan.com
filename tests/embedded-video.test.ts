import { describe, expect, test } from 'bun:test';
import { bookmarkedVideo, embeddedVideo, embeddedVideos } from '../src/lib/embedded-video';
import { renderContent } from '../src/lib/utils/renderContent';

const copy = 'https://files.caseyagollan.com/publishing/videos/vimeo-47460788.mp4';
const player = 'https://player.vimeo.com/video/47460788';
const timeline = '0123456789abcdef';
const sizes = { [player]: { copy, title: 'Big Field', width: 720, height: 1280, timeline } };

describe('which video an address is for', () => {
	test('watch pages, short links and players', () => {
		for (const address of ['https://www.youtube.com/watch?feature=x&amp;v=dQw4w9WgXcQ', 'https://youtu.be/dQw4w9WgXcQ?t=3', '//www.youtube.com/embed/dQw4w9WgXcQ?rel=0', 'http://m.youtube.com/shorts/dQw4w9WgXcQ', 'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ']) expect(embeddedVideo(address)).toEqual({ site: 'youtube', id: 'dQw4w9WgXcQ' });
		for (const address of ['http://vimeo.com/47460788', 'https://vimeo.com/channels/staffpicks/47460788', 'http://player.vimeo.com/video/47460788?title=0&#x26;loop=1', 'https://vimeo.com/47460788/abc123']) expect(embeddedVideo(address)).toEqual({ site: 'vimeo', id: '47460788' });
	});
	test('nothing else', () => {
		for (const address of ['https://www.youtube.com/@someone', 'https://vimeo.com/caseyagollan', 'https://youtube.com.evil.test/watch?v=dQw4w9WgXcQ', 'javascript:alert(1)', 'youtu.be']) expect(embeddedVideo(address)).toBeUndefined();
	});
	test('all those in a text, once each', () => {
		expect(embeddedVideos(`See https://youtu.be/dQw4w9WgXcQ. <iframe src="http://player.vimeo.com/video/1234?x=1"></iframe> [again](https://www.youtube.com/watch?v=dQw4w9WgXcQ)`).map(({ id }) => id)).toEqual(['dQw4w9WgXcQ', '1234']);
	});
});

describe('the site’s own copy in a post', () => {
	const video = `<video src="${copy}" controls preload="metadata" playsinline aria-label="Big Field" width="720" height="1280"></video><span class="timelens-room" data-timelens="${timeline}"></span>`;
	test('takes the place of a bare address, without the 16:9 frame', () => {
		const html = renderContent('https://vimeo.com/47460788', 'markdown', undefined, sizes);
		expect(html).toContain(video);
		expect(html).not.toMatch(/iframe|embed-video/);
	});
	test('takes the place of a pasted player', () => expect(renderContent(`<p><iframe src="http://player.vimeo.com/video/47460788?title=0" width="500"></iframe></p>`, 'html', undefined, sizes)).toBe(`<p>${video}</p>`));
	test('leaves a link and other videos alone', () => {
		expect(renderContent('[Film](https://vimeo.com/47460788) and\n\nhttps://vimeo.com/99999', 'markdown', undefined, sizes)).not.toContain('<video');
	});
});

test('players pasted in with http:// or // show, from https://', () => {
	expect(renderContent('<iframe src="http://www.youtube.com/embed/dQw4w9WgXcQ?rel=0"></iframe><iframe src="//player.vimeo.com/video/1234"></iframe>', 'html')).toBe('<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ?rel=0"></iframe><iframe src="https://player.vimeo.com/video/1234"></iframe>');
	expect(renderContent('<iframe src="http://www.youtube.com.evil.test/embed/dQw4w9WgXcQ"></iframe>', 'html')).toBe('');
});

test('a bookmark is of a video, unless its words already show it', () => {
	const bookmarkOf = 'https://www.youtube.com/watch?v=CiVDzTT4CbE';
	expect(bookmarkedVideo({ type: 'bookmark', bookmarkOf, content: 'Nina Simone' })).toEqual({ site: 'youtube', id: 'CiVDzTT4CbE' });
	expect(bookmarkedVideo({ type: 'bookmark', bookmarkOf, content: 'https://youtu.be/CiVDzTT4CbE' })).toBeUndefined();
	expect(bookmarkedVideo({ type: 'bookmark', bookmarkOf: 'https://example.com/' })).toBeUndefined();
	expect(bookmarkedVideo({ type: 'note', bookmarkOf })).toBeUndefined();
});
