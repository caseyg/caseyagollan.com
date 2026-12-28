import { describe, expect, test } from 'bun:test';
import { vimeoNews, youtubeNews } from '../src/lib/embed-player';
import { renderContent } from '../src/lib/utils/renderContent';

const timeline = '0123456789abcdef';
const room = `<span class="timelens-room" data-timelens="${timeline}"></span>`;
const allow = 'allow="autoplay; fullscreen; picture-in-picture"';

describe('what players say', () => {
	test('YouTube, only the parts that changed', () => {
		expect(youtubeNews(JSON.stringify({ event: 'infoDelivery', info: { currentTime: 4.5, playerState: 1 } }))).toEqual({ ready: true, time: 4.5, duration: undefined, rate: undefined, playing: true, ended: false });
		expect(youtubeNews(JSON.stringify({ event: 'initialDelivery', info: { duration: 0 } }))).toEqual({ ready: true });
		expect(youtubeNews('{"event":"infoDelivery","info":null}')).toEqual({ ready: true });
	});
	test('Vimeo', () => {
		expect(vimeoNews({ event: 'timeupdate', data: { seconds: 3, duration: 60 } })).toEqual({ time: 3, duration: 60 });
		expect(vimeoNews('{"method":"getDuration","value":60}')).toEqual({ ready: true, duration: 60 });
		expect(vimeoNews('{"event":"pause","data":{"seconds":9,"duration":60}}')).toEqual({ time: 9, duration: 60, playing: false });
	});
	test('nothing else', () => {
		for (const read of [youtubeNews, vimeoNews]) for (const data of ['', 'x', 'null', undefined, 7, '{"event":"other"}']) expect(read(data)).toBeUndefined();
	});
});

describe('room for a player’s timeline', () => {
	test('after the frame around a YouTube player, which is told to listen', () => {
		const html = renderContent('https://youtu.be/dQw4w9WgXcQ', 'markdown', undefined, { 'https://www.youtube.com/embed/dQw4w9WgXcQ': { timeline } }).trim();
		expect(html).toBe(`<div class="embed embed-video"><iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ?enablejsapi=1" ${allow} allowfullscreen loading="lazy"></iframe></div>${room}`);
	});
	test('after a pasted Vimeo player', () => {
		expect(renderContent('<p><iframe src="http://player.vimeo.com/video/1234?title=0"></iframe></p>', 'html', undefined, { 'https://player.vimeo.com/video/1234': { timeline } })).toBe(`<p><iframe src="https://player.vimeo.com/video/1234?title=0" ${allow}></iframe>${room}</p>`);
	});
	test('none without a timeline', () => expect(renderContent('https://youtu.be/dQw4w9WgXcQ', 'markdown', undefined, {})).not.toMatch(/timelens|enablejsapi/));
	test('no other permission is kept on a player', () => expect(renderContent('<iframe src="https://www.youtube.com/embed/dQw4w9WgXcQ" allow="camera"></iframe>', 'html')).not.toContain('camera'));
});
