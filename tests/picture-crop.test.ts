import { expect, test } from 'bun:test';
import { canCrop, croppedSize, isWhole } from '../src/lib/picture-crop';

test('pictures that a crop would spoil, and videos, aren’t offered it', () => {
	for (const src of ['https://files.example/a.webp', '/a.JPG?w=2', '/images/no-ending']) expect(canCrop(src)).toBe(true);
	for (const src of ['', '/a.gif', '/a.svg#x', 'https://files.example/a.mp4', 'data:image/svg+xml,x']) expect(canCrop(src)).toBe(false);
});

test('a crop of everything is the picture itself, unless it is turned', () => {
	const size = { width: 100, height: 50 };
	expect(isWhole({ x: 0, y: 0, ...size }, size)).toBe(true);
	expect(isWhole({ x: 0, y: 0, width: 100, height: 49 }, size)).toBe(false);
	expect(isWhole({ x: 0, y: 0, ...size, rotation: 180 }, size)).toBe(false);
});

test('a crop keeps its own pixels up to what a phone can draw', () => {
	expect(croppedSize({ width: 1200, height: 800 })).toEqual({ width: 1200, height: 800 });
	const large = croppedSize({ width: 9000, height: 6000 });
	expect(large.width * large.height).toBeLessThanOrEqual(16_000_000);
	expect(large.width / large.height).toBeCloseTo(1.5, 2);
});
