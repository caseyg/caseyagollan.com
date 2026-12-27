import { expect, test } from 'bun:test';
import { between, heightAt, layOut, placeAt } from '../src/lib/masonry';

const shapes = Array.from({ length: 500 }, (_, i) => 0.3 + ((i * 7919) % 100) / 40 + (i === 50 ? 20 : 0));
const wall = layOut(shapes, { width: 390, min: 144, gap: 8 });

test('fits as many columns as the width allows', () => {
	expect(wall.columns).toBe(2);
	expect(wall.column).toBe(191);
	expect(layOut(shapes, { width: 100, min: 144, gap: 8 }).columns).toBe(1);
	expect(layOut([], { width: 390, min: 144, gap: 8 }).height).toBe(0);
});

test('tiles keep their shape, never overlap, and start in order', () => {
	const next = [0, 0];
	for (let i = 0; i < shapes.length; i++) {
		expect(wall.heights[i]).toBeCloseTo(191 * shapes[i]);
		expect(wall.tops[i]).toBeCloseTo(next[wall.lanes[i]]);
		if (i) expect(wall.tops[i]).toBeGreaterThanOrEqual(wall.tops[i - 1]);
		next[wall.lanes[i]] = wall.tops[i] + wall.heights[i] + 8;
	}
});

test('finds every tile in view, a very tall one that began far above too', () => {
	for (const from of [0, 3000, wall.tops[50] + 3500, wall.height - 500]) {
		const [first, end] = between(wall, from, from + 700);
		const seen = shapes.map((_, i) => i).filter((i) => wall.tops[i] + wall.heights[i] > from && wall.tops[i] < from + 700);
		expect(first).toBeLessThanOrEqual(seen[0]);
		expect(end).toBeGreaterThan(seen.at(-1)!);
	}
});

test('a place on the page and back', () => {
	const starts = [0, 100, 400];
	expect(placeAt(starts, 1000, 250)).toBe(1.5);
	expect(heightAt(starts, 1000, 1.5)).toBe(250);
	expect(placeAt(starts, 1000, 0)).toBe(0);
	expect(placeAt(starts, 1000, 5000)).toBe(3);
	expect(heightAt(starts, 1000, 3)).toBe(1000);
	for (const y of [0, 40, 100, 399, 400, 999]) expect(heightAt(starts, 1000, placeAt(starts, 1000, y))).toBeCloseTo(y);
});
