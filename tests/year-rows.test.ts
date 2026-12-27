import { describe, expect, test } from 'bun:test';
import { yearRows } from '../src/lib/year-rows';

const sizes = { head: 40, part: 60, item: (i: number) => 20 + i };

describe('yearRows', () => {
	test('puts items under a heading per year, and finds each month', () => {
		const list = yearRows(['2023-02-03', '2023-02-01', '2022-12-09', '2022-11-29'], sizes);
		expect(list.rows).toEqual([{ year: '2023', item: 0 }, { item: 0 }, { item: 1 }, { year: '2022', item: 2 }, { item: 2 }, { item: 3 }]);
		expect(list.sizes).toEqual([40, 20, 21, 40, 22, 23]);
		expect(list.heads).toEqual([0, 0, 0, 3, 3, 3]);
		expect(list.months).toEqual([['2023-02', 0], ['2022-12', 3], ['2022-11', 5]]);
	});

	test('parts the list within a year, and before the heading of one', () => {
		expect(yearRows(['2022-12-09', '2022-11-29'], sizes, 1).rows).toEqual([{ year: '2022', item: 0 }, { item: 0 }, { item: 1, parts: true }, { item: 1 }]);
		const list = yearRows(['2023-01-01', '2022-11-29'], sizes, 1);
		expect(list.rows).toEqual([{ year: '2023', item: 0 }, { item: 0 }, { item: 1, parts: true }, { year: '2022', item: 1 }, { item: 1 }]);
		expect(list.months[1]).toEqual(['2022-11', 3]);
	});

	test('lists items with no date, and nothing at all', () => {
		expect(yearRows(['', '2022-11-29'], sizes).rows).toEqual([{ item: 0 }, { year: '2022', item: 1 }, { item: 1 }]);
		expect(yearRows([], sizes)).toEqual({ rows: [], sizes: [], heads: [], months: [] });
	});
});
