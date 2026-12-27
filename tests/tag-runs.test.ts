import { describe, expect, test } from 'bun:test';
import { tagRuns } from '../src/lib/tag-runs';

const tag = (name: string, count: number, more: Partial<{ drafts: number; summary: string; series: object; children: unknown[] }> = {}) => ({ name, count, children: [], ...more });
const names = (tags: ReturnType<typeof tag>[]) => tagRuns(tags).map((run) => run.map((one) => one.name));

describe('tags sharing a line', () => {
	test('small tags next to each other share one, in order', () => {
		expect(names([tag('introduction', 1), tag('adhd', 1), tag('changelog', 7), tag('otso', 0), tag('sandtable', 0)])).toEqual([['introduction', 'adhd'], ['changelog'], ['otso', 'sandtable']]);
	});
	test('a tag with drafts, a description, a series or tags under it keeps its own line', () => {
		expect(names([tag('a', 1), tag('b', 0, { drafts: 1 }), tag('c', 1, { summary: 'about' }), tag('d', 1, { series: {} }), tag('e', 1, { children: [{}] }), tag('f', 1)])).toEqual([['a'], ['b'], ['c'], ['d'], ['e'], ['f']]);
	});
	test('no tags, no lines', () => expect(names([])).toEqual([]));
});
