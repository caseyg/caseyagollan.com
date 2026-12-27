import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import TIMELINES from '../src/lib/data/timelens.json';
import { clockTime, frameAt, parseTimelens } from '../src/lib/timelens';
import { renderContent } from '../src/lib/utils/renderContent';
import { renderSocialSnapshotBody, type SocialSnapshot } from '../src/lib/social-snapshots';
import { thumbnailCount, timelensVtt, videoAddresses } from '../utils/lib/timelens';

const id = '0123456789abcdef';
const film = 'https://files.caseyagollan.com/publishing/film.mp4';

describe('Timelens files', () => {
	test('a written file reads back as its frames', () => {
		const frames = parseTimelens(timelensVtt({ duration: 3750, count: 12, file: `${id}-01.jpg`, width: 160, height: 90 }));
		expect(frames).toHaveLength(12);
		expect(frames[11]).toEqual({ from: 3437.5, to: 3750, file: `${id}-01.jpg`, x: 160, y: 90, width: 160, height: 90 });
	});
	test('reads the minutes-only stamps WebVTT also allows', () => {
		expect(parseTimelens('WEBVTT\n\n01:02.500 --> 01:03.000\na-01.jpg?xywh=0,0,98,90')[0].from).toBe(62.5);
	});
	test('the frame at a moment, the last one past the end', () => {
		const frames = parseTimelens(timelensVtt({ duration: 4, count: 4, file: 'a.jpg', width: 10, height: 10 }));
		expect(frameAt(frames, 1)?.x).toBe(10);
		expect(frameAt(frames, 99)?.x).toBe(30);
		expect(frameAt([], 1)).toBeUndefined();
	});
	test('a frame a second, up to a hundred', () => expect([0.2, 8.1, 5000].map(thumbnailCount)).toEqual([1, 9, 100]));
	test('moments as players write them', () => expect([7.9, 750, 3723].map(clockTime)).toEqual(['0:07', '12:30', '1:02:03']));
	test('finds the videos a post names, and no sites or pictures', () => {
		expect(videoAddresses(`video:\n  - url: ${film}\n---\n![a](https://x.test/b.MOV) https://bsky.app/profile/danabra.mov https://www.webm.org https://x.test/c.jpg`)).toEqual([film, 'https://x.test/b.MOV']);
	});
	test('every video listed has its files', () => {
		for (const name of Object.values(TIMELINES)) for (const end of ['.jpg', '-01.jpg', '.vtt']) expect(existsSync(`static/timelens/${name}${end}`)).toBe(true);
	});
});

describe('room for a timeline', () => {
	const room = `</video><span class="timelens-room" data-timelens="${id}"></span>`;
	test('after a video in Markdown, only when it has one', () => {
		expect(renderContent(`![A film](${film})`, 'markdown', undefined, { [film]: { width: 4, height: 3, timeline: id } })).toContain(room);
		expect(renderContent(`![A film](${film})`, 'markdown', undefined, { [film]: { width: 4, height: 3 } })).not.toContain('timelens');
	});
	test('after a video in HTML', () => expect(renderContent(`<figure><video src="${film}" controls></video></figure>`, 'html', undefined, { [film]: { timeline: id } })).toContain(room));
	test('after a saved post’s video', () => {
		const snapshot: SocialSnapshot = { version: 1, url: 'https://bsky.app/profile/a/post/b', platform: 'bluesky', author: { name: 'A', handle: '@a', url: 'https://bsky.app/profile/a' }, published: '2026-01-01T00:00:00Z', fetchedAt: '2026-01-01T00:00:00Z', html: '', images: [], video: { src: `https://files.caseyagollan.com/publishing/social/${'a'.repeat(64)}.mp4`, alt: '', timeline: id } };
		expect(renderSocialSnapshotBody(snapshot)).toContain(room);
	});
	test('a post can’t name anything but Timelens files', () => expect(renderContent('<span data-timelens="../x">a</span>', 'html')).not.toContain('data-timelens'));
});
