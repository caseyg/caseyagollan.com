import { describe, expect, test } from 'bun:test';
import { AI_DATES, datesBetween } from '../src/lib/ai-dates';
import { AI_CUTOFF, type SlopChoice } from '../src/lib/slop';

const line = (date: string) => ({ key: date, href: '#', kind: 'note', title: date, date });
const choice = (some: Partial<SlopChoice> = {}): SlopChoice => ({ levels: [], providers: [], models: [], about: [], ...some });

describe('AI dates', () => {
	test('are one to a day, newest first, and leave the cutoff its own note', () => {
		const days = AI_DATES.map(({ date }) => date);
		expect(days).toEqual([...new Set(days)].sort().reverse());
		expect(days).not.toContain(AI_CUTOFF);
	});

	test('all part the whole list, except any newer than its first post', () => {
		const dates = datesBetween([line('2026-10-01'), line('2010-01-01')], choice(), false);
		expect(dates).toHaveLength(AI_DATES.length);
		expect(dates[0]).toBe('2026-09-22');
		expect(dates).toContain(AI_CUTOFF);
	});

	test('are only those of a provider or a model chosen, and the cutoff', () => {
		const list = [line('2026-12-01'), line('2010-01-01')];
		expect(datesBetween(list, choice({ models: ['claude opus 5.5'] }), true)).toEqual(['2026-09-22', AI_CUTOFF]);
		expect(datesBetween(list, choice({ providers: ['Anthropic'] }), true)).toEqual(['2026-11-09', '2026-09-22', '2025-02-24', '2023-03-14', AI_CUTOFF]);
		expect(datesBetween(list, choice({ models: ['Markov'] }), true)).toEqual([AI_CUTOFF]);
	});

	test('give way to one where a narrowed list has no post between them', () => {
		const list = [line('2026-12-01'), line('2025-03-01'), line('2023-01-01'), line('2016-05-01'), line('2009-01-01')];
		expect(datesBetween(list, choice({ about: ['AI'] }), true)).toEqual(['2026-11-09', '2025-02-24', AI_CUTOFF, '2016-03-15']);
		expect(datesBetween([line('2010-01-01')], choice({ levels: ['pre'] }), true)).toEqual([AI_CUTOFF]);
		expect(datesBetween([], choice(), true)).toEqual([AI_CUTOFF]);
	});
});
