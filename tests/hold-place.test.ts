import { describe, expect, test } from 'bun:test';
import { nearestPlace, roomNeeded, standIn } from '../src/lib/hold-place';

describe('holding a place while the page changes', () => {
	test('the place nearest the line is the one held, above it or below', () => {
		const tops = [{ id: 'days', top: -400 }, { id: 'hours', top: 30 }, { id: 'words', top: 520 }];
		expect(nearestPlace(tops, 60)).toBe('hours');
		expect(nearestPlace(tops, 300)).toBe('words');
		expect(nearestPlace(tops, -900)).toBe('days');
		expect(nearestPlace([], 60)).toBeUndefined();
	});

	test('a place gone from the page is stood in for by the one before it', () => {
		const order = ['year', 'days', 'hours', 'pictures', 'busiest'];
		const present = (ids: string[]) => (id: string) => ids.includes(id);
		expect(standIn(order, present(order), 'pictures')).toBe('pictures');
		expect(standIn(order, present(['year', 'days', 'hours', 'busiest']), 'pictures')).toBe('hours');
		expect(standIn(order, present(['busiest']), 'days')).toBe('busiest');
		expect(standIn(order, present([]), 'days')).toBeUndefined();
	});

	test('a short year is given the height its place needs to reach the line', () => {
		// The place is 1,200px down a container whose top is 300px above the window's; the window is 800 tall, the line 60 down it.
		expect(roomNeeded(900, -300, 800, 60)).toBe(1940);
	});
});
