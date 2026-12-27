import { expect, test } from 'bun:test';
import { firstAtOrBefore } from '../src/lib/date-scroll';

const days = ['2026-12-27', '2026-12-01', '2026-10-05', '2018-03-31', '2018-03-01', '2008-01-09'];

test('a month begins at its newest day', () => {
	expect(firstAtOrBefore(days, '2026-12')).toBe(0);
	expect(firstAtOrBefore(days, '2026-10')).toBe(2);
	expect(firstAtOrBefore(days, '2018-03')).toBe(3);
	expect(firstAtOrBefore(days, '2008-01')).toBe(5);
});

test('a month with nothing in it gives the one before it, or the end', () => {
	expect(firstAtOrBefore(days, '2026-11')).toBe(2);
	expect(firstAtOrBefore(days, '2007-12')).toBe(6);
	expect(firstAtOrBefore([], '2026-12')).toBe(0);
});
