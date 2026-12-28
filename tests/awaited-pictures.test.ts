import { describe, expect, test } from 'bun:test';
import { heldRooms, type Awaiting, type Held, type HeldBlock } from '../src/lib/components/editor/awaited-pictures';
import type { AwaitedPicture } from '../src/lib/video-post';

const VIDEO = 'https://files.example/a.mp4';
const awaiting = (list: AwaitedPicture[], writing = false): Awaiting => ({ video: VIDEO, shape: { width: 16, height: 9 }, list, writing });
const video: HeldBlock = { key: 'v', text: '', figure: `![](${VIDEO})` };
const words = (key: string, text: string): HeldBlock => ({ key, text });
const picture = (key: string, at: number): HeldBlock => ({ key, text: 'Alt', figure: `<figure><img src="/a.webp" alt="Alt"><figcaption><a href="${VIDEO}#t=${at}">0:${at}</a></figcaption></figure>` });
const held = (...rooms: [string, number | null][]): Held => new Map(rooms);

describe('the room held for a picture on its way', () => {
	const list: AwaitedPicture[] = [{ at: 10.4, after: 'One is said', state: 'waiting' }, { at: 30, after: 'Two is said', state: 'waiting' }];

	test('is under the paragraph the picture goes with, and gone once the picture is there', () => {
		const text = [video, words('a', 'One is said here.'), words('b', 'Two is said  here.')];
		expect(heldRooms(text, awaiting(list), held())).toEqual(held(['a', 10.4], ['b', 30]));
		expect(heldRooms([...text.slice(0, 2), picture('p', 10), text[2]], awaiting(list), held(['a', 10.4], ['b', 30]))).toEqual(held(['b', 30]));
		expect(heldRooms(text, undefined, held(['a', 10.4]))).toEqual(held());
	});

	test('stays while the paragraph is rewritten, and while a picture already put in is still coming', () => {
		const text = [video, words('a', 'Quite different now.'), words('b', 'Two is said here.')];
		expect(heldRooms(text, awaiting(list), held(['a', 10.4]))).toEqual(held(['a', 10.4], ['b', 30]));
		const added = awaiting([{ ...list[0], state: 'added' }]);
		expect(heldRooms(text, added, held(['a', 10.4]))).toEqual(held(['a', 10.4]));
		// Opened later, with the picture deleted since: nothing to wait for.
		expect(heldRooms([words('a', 'One is said here.')], added, held())).toEqual(held());
	});

	test('is given back when a picture is left out', () => {
		expect(heldRooms([words('a', 'One is said here.')], awaiting([{ ...list[0], state: 'none' }]), held(['a', 10.4]))).toEqual(held());
	});

	test('comes with a new paragraph, before the job has been asked about it', () => {
		const text = [video, words('a', 'One is said here.'), words('b', 'Three is said here.')];
		expect(heldRooms(text, awaiting([list[0]], true), held(['a', null], ['b', null]))).toEqual(held(['a', 10.4], ['b', null]));
		expect(heldRooms([...text, picture('p', 99)], awaiting([list[0]], true), held(['b', null]))).toEqual(held(['a', 10.4]));
	});

	test('beside its paragraph, a picture already there is the block before it', () => {
		const beside = { ...awaiting([], true), beside: true };
		expect(heldRooms([video, picture('p', 99), words('a', 'One.'), words('b', 'Two.')], beside, held(['a', null], ['b', null]))).toEqual(held(['b', null]));
		// The video isn't its picture.
		expect(heldRooms([video, words('a', 'One.')], beside, held(['a', null]))).toEqual(held(['a', null]));
	});

	test('two paragraphs that begin alike each have their own', () => {
		const twice = list.map(one => ({ ...one, after: 'So' }));
		expect(heldRooms([words('a', 'So here.'), words('b', 'So there.')], awaiting(twice), held())).toEqual(held(['a', 10.4], ['b', 30]));
	});

	test('follows the video, then each picture, where nothing is said', () => {
		const silent = list.map(one => ({ ...one, after: '' }));
		expect(heldRooms([video], awaiting(silent), held())).toEqual(held(['v', 10.4]));
		expect(heldRooms([video, picture('p', 10)], awaiting([{ ...silent[0], state: 'added' }, silent[1]]), held(['v', 10.4]))).toEqual(held(['p', 30]));
	});
});
