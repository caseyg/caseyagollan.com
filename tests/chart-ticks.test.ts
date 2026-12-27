import { describe, expect, test } from 'bun:test';
import { ticksThatFit } from '../src/lib/chart-ticks';

describe('ticks under a chart', () => {
	const years = Array.from({ length: 19 }, (_, i) => 2008 + i);
	test('all are shown where there is room', () => {
		expect(ticksThatFit(years, 1000)).toEqual(years);
	});
	test('a narrow chart names every third year, the newest among them', () => {
		expect(ticksThatFit(years, 280)).toEqual([2008, 2011, 2014, 2017, 2020, 2023, 2026]);
	});
	test('an unmeasured chart is taken for a phone', () => {
		expect(ticksThatFit(years, 0).at(-1)).toBe(2026);
		expect(ticksThatFit(years, 0).length).toBeLessThan(10);
	});
});
