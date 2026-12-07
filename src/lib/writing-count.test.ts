import { describe, expect, test } from 'bun:test';
import { countWords, readingMinutes } from './writing-count.svelte';

describe('countWords', () => {
	test('counts link text, not addresses or marks', () => {
		expect(countWords('Read **this** [great piece](https://example.com/x/y) now.')).toBe(5);
	});
	test('skips front matter and code blocks', () => {
		expect(countWords('---\ntitle: Hi\n---\nOne two\n\n```\nconst a = 1;\n```\nthree')).toBe(3);
	});
	test('keeps contractions as one word', () => {
		expect(countWords("it's don’t")).toBe(2);
	});
	test('empty is zero', () => {
		expect(countWords('  \n# ')).toBe(0);
	});
});

describe('readingMinutes', () => {
	test('at least a minute for any words', () => {
		expect(readingMinutes(10)).toBe(1);
		expect(readingMinutes(0)).toBe(0);
		expect(readingMinutes(2380)).toBe(10);
	});
});
