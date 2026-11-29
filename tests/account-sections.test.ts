import { describe, expect, test } from 'bun:test';
import { ACCOUNT_SECTIONS, accountPlace } from '../src/lib/account-sections';

const place = (rest: string) => accountPlace(new URL(`https://caseyagollan.com/account${rest}`));

describe('account settings addresses', () => {
	test('a group opens by its own name', () => {
		for (const { value } of ACCOUNT_SECTIONS) expect(place(`#${value}`)).toEqual({ section: value });
	});
	test('a block opens its group and is brought into view', () => {
		expect(place('#skills')).toEqual({ section: 'chat', anchor: 'skills' });
		expect(place('#connections-chat')).toEqual({ section: 'chat', anchor: 'connections-chat' });
		expect(place('#pictures')).toEqual({ section: 'saves', anchor: 'pictures' });
		expect(place('#sources')).toEqual({ section: 'saves', anchor: 'sources' });
		expect(place('#format')).toEqual({ section: 'posting', anchor: 'format' });
		expect(place('#bluesky')).toEqual({ section: 'posting', anchor: 'bluesky' });
		expect(place('#tokens')).toEqual({ section: 'security', anchor: 'tokens' });
	});
	test('the groups from before still open something', () => {
		expect(place('#tools').section).toBe('posting');
		expect(place('#connections').section).toBe('posting');
		expect(place('#newsletter')).toEqual({ section: 'posting', anchor: 'newsletter' });
	});
	test('a sign-in callback lands on its block', () => {
		expect(place('?bluesky=connected')).toEqual({ section: 'posting', anchor: 'bluesky' });
		expect(place('?mastodon=error&message=No')).toEqual({ section: 'posting', anchor: 'mastodon' });
		expect(place('?mcp=connected&server=readwise')).toEqual({ section: 'chat', anchor: 'connections-chat' });
	});
	test('anything else leaves the page where it is', () => {
		expect(place('')).toEqual({});
		expect(place('#nothing')).toEqual({});
	});
});
