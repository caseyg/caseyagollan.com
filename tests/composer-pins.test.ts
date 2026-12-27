import { describe, expect, test } from 'bun:test';
import { DEFAULT_PINS, parsePins, pinPath, withoutPin, withPin } from '../src/lib/composer-pins';
import { pinnable, pinnedPost, readPins, writePins } from '../src/lib/server/composer-pins';
import type { Post } from '../src/lib/posts-types';

const post = (over: Partial<Post>): Post => ({ slug: 'a', type: 'note', date: '2026-12-17T10:00:00-05:00', content: '', ...over }) as Post;
const posts = [
	post({ slug: 'how', type: 'article', title: 'How', content: 'Some **words** to follow.', previousUrls: ['/2026/12/17/old/'] }),
	post({ slug: 'untitled', content: 'Just a note.' })
];

function bucket(start?: string) {
	const files = new Map<string, string>(start === undefined ? [] : [['private/composer/pins.json', start]]);
	return {
		get: async (key: string) => (files.has(key) ? { json: async () => JSON.parse(files.get(key)!) } : null),
		put: async (key: string, body: string) => { files.set(key, body); }
	} as unknown as R2Bucket;
}

describe('composer pins', () => {
	test('a post is pinned by its path, from any address of it on this site', () => {
		expect(pinPath('https://caseyagollan.com/2026/12/17/how/')).toBe('/2026/12/17/how/');
		expect(pinPath(' /2026/12/17/how ')).toBe('/2026/12/17/how/');
		expect(pinPath('https://caseyagollan.com/2026/12/17/how/in/meta/?x=1')).toBe('/2026/12/17/how/');
		for (const other of ['https://example.com/2026/12/17/how/', '//example.com/2026/12/17/how/', '/tags/meta/', 'javascript:alert(1)', '/2026/12/17/%E0%A4%A/', 3]) expect(pinPath(other)).toBe('');
	});
	test('starts with the example, and stays empty once emptied', async () => {
		expect(await readPins(bucket())).toEqual([...DEFAULT_PINS]);
		const state = bucket();
		await writePins(state, []);
		expect(await readPins(state)).toEqual([]);
		expect(parsePins({ pins: ['/2026/12/17/how/', '/2026/12/17/how', 'nope'] })).toEqual(['/2026/12/17/how/']);
	});
	test('pins that cannot be read are an error, not the starting ones', async () => {
		expect(readPins(bucket('{'))).rejects.toThrow();
	});
	test('adds once and removes', () => {
		expect(withPin(['/a/'], '/a/')).toEqual(['/a/']);
		expect(withoutPin(withPin(['/a/'], '/b/'), '/a/')).toEqual(['/b/']);
	});
	test('shows a title and how the post begins, and follows a renamed post', () => {
		expect(pinnedPost('/2026/12/17/how/', posts)).toEqual({ href: '/2026/12/17/how/', title: 'How', text: 'Some words to follow.' });
		expect(pinnedPost('/2026/12/17/old/', posts).title).toBe('How');
		expect(pinnedPost('/2026/12/17/untitled/', posts)).toEqual({ href: '/2026/12/17/untitled/', title: '', text: 'Just a note.' });
		expect(pinnedPost('/2026/12/18/not-built-yet/', posts)).toEqual({ href: '/2026/12/18/not-built-yet/', title: 'not built yet' });
	});
	test('only a post the site has can be pinned', () => {
		expect(pinnable('/2026/12/17/old/', posts)).toBe('/2026/12/17/how/');
		expect(pinnable('/2026/12/18/nothing/', posts)).toBe('');
	});
});
