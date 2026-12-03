import { describe, expect, test } from 'bun:test';
import { COPY_NETWORKS, copiesFromFields, copyMeasure, copyNetworks, copyProblems, storedCopies } from '../src/lib/social-copies';
import { fieldsFromForm } from '../src/lib/composer-kinds';
import { convertFields } from '../src/lib/post-type-change';
import { entryFromFields } from '../src/lib/server/publishing/composer';

const bluesky = 'https://example.com/syndication/bluesky', mastodon = 'https://example.com/syndication/mastodon';
const both = [COPY_NETWORKS.bluesky, COPY_NETWORKS.mastodon];

describe('social copies', () => {
	test('networks come from the chosen syndicate-to addresses, the tighter limit first', () => {
		expect(copyNetworks([mastodon, bluesky]).map(network => network.service)).toEqual(['bluesky', 'mastodon']);
		expect(copyNetworks([mastodon])).toEqual([COPY_NETWORKS.mastodon]);
		expect(copyNetworks([])).toEqual([]);
	});

	test('a shared copy is measured by the network it is closest to outgrowing', () => {
		const shared = copyMeasure(both);
		expect(shared.limit).toBe(300);
		expect(shared.fits('x'.repeat(300))).toBe(true);
		expect(shared.fits('x'.repeat(301))).toBe(false);
		expect(copyMeasure([COPY_NETWORKS.mastodon]).fits('x'.repeat(500))).toBe(true);
	});

	test('a form with no copy has none; a shared one is linked, a network’s own is not', () => {
		expect(copiesFromFields({ content: 'Hi' })).toBeNull();
		expect(copiesFromFields({ 'syndication-thread': ['One', 'Two'] })).toEqual({ linked: true, threads: { bluesky: ['One', 'Two'], mastodon: ['One', 'Two'] } });
		expect(copiesFromFields({ 'syndication-thread-mastodon': ['Toot'] })).toEqual({ linked: false, threads: { bluesky: ['Toot'], mastodon: ['Toot'] } });
		expect(copiesFromFields({ 'syndication-thread-bluesky': ['Skeet'], 'syndication-thread-mastodon': ['Toot'] })).toEqual({ linked: false, threads: { bluesky: ['Skeet'], mastodon: ['Toot'] } });
	});

	test('stored copies drop blank posts and networks that were not chosen', () => {
		const fields = { 'syndication-thread': ['One', ' ', 'Two\r\n'], 'syndication-thread-bluesky': ['Skeet'], 'syndication-thread-mastodon': [''] };
		expect(storedCopies(fields, [COPY_NETWORKS.mastodon])).toEqual({ shared: ['One', 'Two'] });
		expect(storedCopies(fields, both)).toEqual({ shared: ['One', 'Two'], bluesky: ['Skeet'] });
	});

	test('each copy is checked against the networks it goes to', () => {
		const long = 'x'.repeat(301);
		expect(copyProblems({ shared: [long] }, both)).toEqual(['The Bluesky post can have at most 300 characters.']);
		expect(copyProblems({ shared: [long], bluesky: ['Short'] }, both)).toEqual([]);
		expect(copyProblems({ mastodon: ['ok', 'y'.repeat(501)] }, both)).toEqual(['Each Mastodon post can have at most 500 characters.']);
		expect(copyProblems({ shared: Array(21).fill('x') }, [COPY_NETWORKS.bluesky])).toEqual(['A Bluesky thread can have at most 20 posts.']);
	});

	test('the composer sends copies with the post, only when it is syndicated', () => {
		const form = (extra: [string, string][]) => fieldsFromForm(new URLSearchParams([['content', 'Hello'], ['format', 'text'], ...extra]));
		const shared = entryFromFields('note', form([['syndicate-to', bluesky], ['syndicate-to', mastodon], ['syndication-thread', 'One'], ['syndication-thread', 'Two']]), 'America/New_York');
		expect(shared.properties['syndication-thread']).toEqual(['One', 'Two']);
		const own = entryFromFields('note', form([['syndicate-to', bluesky], ['syndicate-to', mastodon], ['syndication-thread-bluesky', 'Skeet'], ['syndication-thread-mastodon', 'Toot']]), 'America/New_York');
		expect(own.properties['syndication-thread-bluesky']).toEqual(['Skeet']);
		expect(own.properties['syndication-thread-mastodon']).toEqual(['Toot']);
		expect(own.properties['syndication-thread']).toBeUndefined();
		const unsent = entryFromFields('note', form([['syndication-thread', 'One']]), 'America/New_York');
		expect(unsent.properties['syndication-thread']).toBeUndefined();
		expect(() => entryFromFields('note', form([['syndicate-to', bluesky], ['syndication-thread', 'x'.repeat(301)]]), 'America/New_York')).toThrow('The Bluesky post can have at most 300 characters.');
	});

	test('a change of post type keeps the copies', () => {
		const fields = { content: 'Hello', 'syndicate-to': [bluesky], 'syndication-thread': ['One', 'Two'] };
		expect(convertFields('note', 'article', fields).fields['syndication-thread']).toEqual(['One', 'Two']);
		expect(convertFields('note', 'like', fields).fields['syndication-thread']).toBeUndefined();
	});
});
