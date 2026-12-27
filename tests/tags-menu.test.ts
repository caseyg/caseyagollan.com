import { expect, test } from 'bun:test';
import { tagOptions } from '../src/lib/tags-menu';

const entries = [{ name: 'Essays', count: 3, series: true }, { name: 'web', count: 9 }, { name: 'test', count: 2, hidden: true }];

test('a tag page offers every tag but the hidden, series under their own heading', () => {
	expect(tagOptions(entries, 'web')).toEqual([
		{ value: 'Essays', label: '#Essays', href: '/tags/essays/', count: 3, group: 'Series' },
		{ value: 'web', label: '#web', href: '/tags/web/', count: 9, group: 'Tags' }
	]);
});

test("a hidden tag is in its own page's menu", () => {
	expect(tagOptions(entries, 'Test').map((one) => one.value)).toEqual(['Essays', 'web', 'test']);
});

test('without a series there are no headings', () => {
	expect(tagOptions([{ name: 'web', count: 9 }], 'web')[0]).not.toHaveProperty('group');
});
