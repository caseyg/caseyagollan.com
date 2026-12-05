import { describe, expect, test } from 'bun:test';
import { followable, yields } from '../src/lib/here.svelte';
import { cleanView, visitorColor, tableRoom, VISITOR_COLORS, parseClientMessage } from '../src/lib/presence';
import { callTable } from '../src/lib/call';

describe('messages to a room', () => {
	test('drops anything malformed, and what pages no longer send', () => {
		for (const raw of ['nope', '{}', '[]', 'null', JSON.stringify({ type: 'move', x: 0.5, y: 300 }), JSON.stringify({ type: 'chat', message: 'hi' }), JSON.stringify({ type: 'leave' }), 'x'.repeat(600), 42]) {
			expect(parseClientMessage(raw)).toBeNull();
		}
	});
});

describe('rooms', () => {
	test('one room per table', () => {
		expect(tableRoom('calm1234')).toBe('/tables/calm1234');
		expect(callTable(tableRoom('calm1234'))).toBe('calm1234');
	});

	// `cursorRequest` answers 404 for any room `callTable` doesn't name.
	test('only tables have rooms', () => {
		for (const path of ['/', '/library', '/2026/11/18/post', '/tables', '/tables/calm1234/embed']) expect(callTable(path)).toBeNull();
	});

	test('colors are steady', () => {
		expect(visitorColor('abc')).toBe(visitorColor('abc'));
		expect(VISITOR_COLORS as readonly string[]).toContain(visitorColor('xyz'));
	});
});

describe('views of a table', () => {
	test('a view is passed on with its numbers kept within reason', () => {
		expect(parseClientMessage(JSON.stringify({ type: 'view', view: { x: -120.5, y: 40, z: 0.5, w: 1280, h: 720 } }))).toEqual({ type: 'view', view: { x: -120.5, y: 40, z: 0.5, w: 1280, h: 720 } });
		expect(cleanView({ x: 1e12, y: -1e12, z: 1000, w: 1e9, h: 1e9 })).toEqual({ x: 10_000_000, y: -10_000_000, z: 64, w: 20_000, h: 20_000 });
		expect(cleanView({ x: 0, y: 0, z: 1, w: 800, h: 600, following: 'abc', extra: 'dropped' })).toEqual({ x: 0, y: 0, z: 1, w: 800, h: 600, following: 'abc' });
	});

	test('anything that is not a view is refused', () => {
		expect(parseClientMessage(JSON.stringify({ type: 'view' }))).toBeNull();
		expect(cleanView({ x: 0, y: 0, z: 0, w: 800, h: 600 })).toBeNull();
		expect(cleanView({ x: 0, y: 0, z: 1, w: 0, h: 600 })).toBeNull();
		expect(cleanView({ x: '0', y: 0, z: 1, w: 800, h: 600 })).toBeNull();
		expect(cleanView({ x: NaN, y: 0, z: 1, w: 800, h: 600 })).toBeNull();
		expect(cleanView({ x: 0, y: 0, z: 1, w: 800, h: 600, following: 'x'.repeat(101) })).toEqual({ x: 0, y: 0, z: 1, w: 800, h: 600 });
	});

	const view = { x: 0, y: 0, z: 1, w: 800, h: 600 };

	test('only people who have said what they see can be followed, in a steady order', () => {
		const others = { b: { color: '#fff', view }, a: { color: '#000', view }, c: { color: '#f00' } };
		expect(followable(others, 'b')).toEqual([{ id: 'a', color: '#000', following: false }, { id: 'b', color: '#fff', following: true }]);
		expect(followable({}, '')).toEqual([]);
	});

	test('whoever was following first gives way when the person they follow starts following them', () => {
		const leader = { color: '#fff', view: { ...view, following: 'me' } };
		expect(yields(leader, 'me', false)).toBe(true);
		// They were following already when this page began: they are the one to give way.
		expect(yields(leader, 'me', true)).toBe(false);
		expect(yields({ color: '#fff', view: { ...view, following: 'someone-else' } }, 'me', false)).toBe(false);
		expect(yields({ color: '#fff', view }, 'me', false)).toBe(false);
		expect(yields(undefined, 'me', false)).toBe(false);
	});
});
