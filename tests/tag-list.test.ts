import { describe, expect, test } from 'bun:test';
import { addTags, cleanTag, parseTags, suggestTags } from '../src/lib/tag-list';

describe('tag list', () => {
	test('cleans a typed tag', () => {
		expect(cleanTag('  #indieweb ')).toBe('indieweb');
		expect(cleanTag('##')).toBe('');
	});

	test('reads comma-separated text once per tag', () => {
		expect(parseTags('one, two,, #three, One')).toEqual(['one', 'two', 'three']);
		expect(parseTags('')).toEqual([]);
	});

	test('adds tags in the spelling already used on the site', () => {
		expect(addTags(['art'], ['IndieWeb', ' art ', '#new'], ['indieweb'])).toEqual(['art', 'indieweb', 'new']);
	});

	test('suggests tags starting with the text first, leaving out chosen ones', () => {
		const known = ['design', 'indieweb', 'web', 'webmention', 'cobweb'];
		expect(suggestTags(known, ['web'], 'web')).toEqual(['webmention', 'indieweb', 'cobweb']);
		expect(suggestTags(known, [], '#WEB', 2)).toEqual(['web', 'webmention']);
		expect(suggestTags(['webmention', 'web'], [], 'web')).toEqual(['web', 'webmention']);
		expect(suggestTags(known, ['design'], '', 2)).toEqual(['indieweb', 'web']);
	});
});
