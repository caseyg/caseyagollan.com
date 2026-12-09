import { expect, test } from 'bun:test';
import { canPlace, chosenPhotos, photosFor, photosOn, placePhoto, removePhoto, sharePlacement, startPhotos } from '../src/lib/thread-photos';
import { mentionPairs, swapMentions } from '../src/lib/mention-swap';

const stored = ['a', 'b', 'c', 'd', 'e'].map(name => ({ url: `https://files.example.com/${name}.png`, alt: name }));
const url = (name: string) => `https://files.example.com/${name}.png`;
const both = ['bluesky', 'mastodon'] as const;

test('photos start on the first post of both networks, four to a post, or where the post stored them', () => {
	const photos = startPhotos(stored);
	expect(photos.slice(0, 4).every(photo => photo.on.bluesky === 0 && photo.on.mastodon === 0)).toBe(true);
	expect(photos[4].on).toEqual({});
	expect(startPhotos([{ ...stored[0], post: 2 }])[0].on).toEqual({ bluesky: 2, mastodon: 2 });
	// A network the stored placement leaves out doesn't get the photo.
	expect(startPhotos([{ ...stored[0], post: 1, on: { mastodon: 3 } }])[0].on).toEqual({ mastodon: 3 });
});

test('a photo moves to another post of one network without moving on the other', () => {
	const counts = { bluesky: 3, mastodon: 1 };
	let photos = placePhoto(startPhotos(stored), url('b'), ['bluesky'], 2, counts);
	expect(photosOn(photos, 'bluesky', 2, 3).map(photo => photo.alt)).toEqual(['b']);
	expect(photosOn(photos, 'mastodon', 0, 1).map(photo => photo.alt)).toEqual(['a', 'b', 'c', 'd']);
	// A full post takes no more, and the photos stay as they were.
	expect(canPlace(photos, url('e'), ['mastodon'], 0, counts)).toBe(false);
	expect(placePhoto(photos, url('e'), ['mastodon'], 0, counts)).toBe(photos);
	expect(canPlace(photos, url('e'), ['bluesky'], 0, counts)).toBe(true);
	photos = removePhoto(photos, url('a'), ['mastodon']);
	expect(photos[0].on).toEqual({ bluesky: 0 });
	// A shared text carries one placement: the first network's.
	expect(sharePlacement(photos, 'bluesky', ['mastodon']).map(photo => photo.on.mastodon)).toEqual([0, 2, 0, 0, undefined]);
});

test('a photo past the end of a shortened thread goes on its last post', () => {
	const photos = placePhoto(startPhotos(stored.slice(0, 1)), url('a'), ['bluesky'], 4, { bluesky: 5 });
	expect(photosOn(photos, 'bluesky', 1, 2)).toHaveLength(1);
	expect(chosenPhotos(photos, ['bluesky'], { bluesky: 2 })).toEqual([{ url: url('a'), alt: 'a', post: 1, on: { bluesky: 1 } }]);
});

test('a send carries each photo with its post per network, and only the networks it goes to', () => {
	let photos = startPhotos(stored.slice(0, 2));
	photos = removePhoto(placePhoto(photos, url('b'), ['mastodon'], 1, { bluesky: 1, mastodon: 2 }), url('a'), ['mastodon']);
	const sent = chosenPhotos(photos, [...both], { bluesky: 1, mastodon: 2 });
	expect(sent).toEqual([{ url: url('a'), alt: 'a', post: 0, on: { bluesky: 0 } }, { url: url('b'), alt: 'b', post: 0, on: { bluesky: 0, mastodon: 1 } }]);
	expect(photosFor(sent, 'bluesky')).toEqual([{ url: url('a'), alt: 'a' }, { url: url('b'), alt: 'b' }]);
	expect(photosFor(sent, 'mastodon')).toEqual([{ url: url('b'), alt: 'b', post: 1 }]);
	// A photo only Mastodon gets is left out of a send to Bluesky alone.
	expect(chosenPhotos(removePhoto(photos, url('b'), ['bluesky']), ['bluesky'], { bluesky: 1 }).map(photo => photo.alt)).toEqual(['a']);
	// Photos stored with one placement go to every network as before.
	expect(photosFor([{ url: url('a'), alt: '', post: 2 }], 'mastodon')).toEqual([{ url: url('a'), alt: '', post: 2 }]);
});

test('mentions turn into the other network’s handle for people known on both', () => {
	const pairs = mentionPairs(
		[{ members: ['@caseyagollan.com', '@caseyg@social.coop', 'caseyagollan.com'] }, { members: ['@two.bsky.social', '@two@a.example', '@two@b.example'] }],
		[{ service: 'bluesky', handle: 'Erin.bsky.social', name: 'Erin K' }, { service: 'mastodon', handle: 'erin@xoxo.zone', name: 'Erin K' }, { service: 'bluesky', handle: 'solo.bsky.social', name: 'Solo' },
			{ service: 'bluesky', handle: 'caseyagollan.com', name: 'Casey' }, { service: 'mastodon', handle: 'other@example.social', name: 'Aaron' }]);
	// A person with two handles on one network is not guessed at; a grouped person wins over a shared name.
	expect(pairs).toEqual([{ bluesky: 'caseyagollan.com', mastodon: 'caseyg@social.coop' }, { bluesky: 'erin.bsky.social', mastodon: 'erin@xoxo.zone' }]);
	const text = 'cc @caseyagollan.com, (@Erin.bsky.social) and @solo.bsky.social. Mail me@caseyagollan.com';
	expect(swapMentions(text, 'mastodon', pairs)).toBe('cc @caseyg@social.coop, (@erin@xoxo.zone) and @solo.bsky.social. Mail me@caseyagollan.com');
	expect(swapMentions(swapMentions(text, 'mastodon', pairs), 'bluesky', pairs)).toBe(text.replace('Erin', 'erin'));
	expect(swapMentions(text, 'bluesky', pairs)).toBe(text);
	expect(swapMentions('Thanks @caseyg@social.coop.', 'bluesky', pairs)).toBe('Thanks @caseyagollan.com.');
});

test('a post taken out of a thread takes its photos with it, and the later posts keep theirs', async () => {
	const { dropPost } = await import('../src/lib/thread-photos');
	const { warningDrop } = await import('../src/lib/social-copies');
	const photos = [{ url: 'a', alt: '', on: { bluesky: 0, mastodon: 0 } }, { url: 'b', alt: '', on: { bluesky: 1, mastodon: 1 } }, { url: 'c', alt: '', on: { bluesky: 2, mastodon: 1 } }];
	// Bluesky's post 2 goes: its photo goes on no post there, and the one after moves up.
	expect(dropPost(photos, ['bluesky'], 1).map(photo => photo.on)).toEqual([{ bluesky: 0, mastodon: 0 }, { mastodon: 1 }, { bluesky: 1, mastodon: 1 }]);
	// A shared thread takes it out of both.
	expect(dropPost(photos, ['bluesky', 'mastodon'], 0).map(photo => photo.on)).toEqual([{}, { bluesky: 0, mastodon: 0 }, { bluesky: 1, mastodon: 0 }]);
	expect(warningDrop(['A', '', 'C'], 3, 1)).toEqual(['A', 'C']);
	expect(warningDrop(['A'], 3, 0)).toEqual(['A', 'A']);
});

test('a shared text goes out with each network’s handles, and a handle chosen by hand wins', async () => {
	const { handleFor, mentionsIn } = await import('../src/lib/mention-swap');
	const pairs = [{ bluesky: 'caseyagollan.com', mastodon: 'caseyg@social.coop' }];
	const text = 'Thanks @caseyagollan.com, and @someone.bsky.social. Also @caseyg@social.coop!';
	expect(mentionsIn(text)).toEqual(['caseyagollan.com', 'someone.bsky.social', 'caseyg@social.coop']);
	expect(swapMentions(text, 'mastodon', pairs)).toBe('Thanks @caseyg@social.coop, and @someone.bsky.social. Also @caseyg@social.coop!');
	// Someone with no handle known on Mastodon gets one chosen by hand there; Bluesky keeps theirs.
	const handles = { 'someone.bsky.social': { mastodon: '@someone@mastodon.social' } };
	expect(handleFor('someone.bsky.social', 'mastodon', pairs, handles)).toBe('someone@mastodon.social');
	expect(handleFor('someone.bsky.social', 'bluesky', pairs, handles)).toBeUndefined();
	expect(swapMentions(text, 'mastodon', pairs, handles)).toBe('Thanks @caseyg@social.coop, and @someone@mastodon.social. Also @caseyg@social.coop!');
	expect(swapMentions(text, 'bluesky', pairs, handles)).toBe('Thanks @caseyagollan.com, and @someone.bsky.social. Also @caseyagollan.com!');
	// A choice wins over the pair; an empty one goes back to it.
	expect(handleFor('caseyagollan.com', 'mastodon', pairs, { 'caseyagollan.com': { mastodon: 'casey@other.example' } })).toBe('casey@other.example');
	expect(handleFor('caseyagollan.com', 'mastodon', pairs, { 'caseyagollan.com': { mastodon: '' } })).toBe('caseyg@social.coop');
});
