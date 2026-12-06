import { describe, expect, test } from 'bun:test';
import { COMPOSER_KINDS, type ComposerFields, type ComposerKind } from '../src/lib/composer-kinds';
import { convertFields } from '../src/lib/post-type-change';
import { entryFromFields, fieldsFromProperties } from '../src/lib/server/publishing/composer';
import { readDocument } from '../src/lib/server/publishing/document';
import { retypeOperations, storedKind } from '../src/lib/server/publishing/post-retype';
import { setup } from './helpers/micropub';

const zone = 'America/New_York';
const kinds = Object.keys(COMPOSER_KINDS) as ComposerKind[];
/** A filled-in form for every type, each of which publishes as it stands. */
const SAMPLES: Record<ComposerKind, ComposerFields> = {
	note: { content: 'Hello', location: 'Brooklyn' }, article: { name: 'A title', summary: 'In short', content: 'Body', format: 'markdown' },
	reply: { 'in-reply-to': 'https://a.example/post', content: 'Agreed' }, quotation: { quote: 'To be', 'cite-author': 'Hamlet', 'cite-name': 'The play', 'cite-url': 'https://a.example/play', content: 'Still good' },
	issue: { 'in-reply-to': 'https://github.com/a/b', name: 'It breaks', content: 'Steps' }, bookmark: { 'bookmark-of': 'https://a.example/', name: 'A page', content: 'Worth it' },
	like: { 'like-of': 'https://a.example/post' }, repost: { 'repost-of': 'https://a.example/post', content: 'This' }, rsvp: { 'in-reply-to': 'https://a.example/event', rsvp: 'yes' },
	collection: { name: 'Links', children: ['https://a.example/1', 'https://a.example/2', 'https://a.example/3'] }, photo: { photo: ['https://files.example/a.jpg'], 'photo-alt': ['A cat'], content: 'Cat' },
	video: { video: ['https://files.example/a.mp4'], content: 'Clip' }, audio: { audio: ['https://files.example/a.mp3'], name: 'Song' },
	checkin: { 'venue-name': 'Cafe', 'venue-url': 'https://cafe.example/', locality: 'Brooklyn', location: 'geo:40.7,-73.9' }, venue: { name: 'The Strand', locality: 'New York' },
	event: { name: 'Party', start: '2026-12-01T19:00', end: '2026-12-01T22:00', 'location-name': 'The Hall' },
	itinerary: { legs: [{ 'transit-type': 'air', operator: 'AA', number: '1', origin: 'JFK', destination: 'SFO', departure: '2026-12-01T09:00', arrival: '2026-12-01T12:00' }] },
	read: { 'cite-name': 'Piranesi', 'cite-author': 'Susanna Clarke', 'cite-url': 'https://a.example/book', 'read-status': 'finished' },
	watch: { 'cite-name': 'A film' }, listen: { 'cite-name': 'An album' }, play: { 'cite-name': 'A game' }, jam: { 'cite-name': 'A song', 'cite-author': 'A band' },
	review: { 'item-name': 'A film', 'item-url': 'https://a.example/film', rating: '4', name: 'Better than expected', content: 'Good' },
	food: { 'food-name': 'Dumplings' }, drink: { 'food-name': 'Tea' }, exercise: { activity: 'run', distance: '5 km', duration: '30' },
	recipe: { name: 'Soup', ingredients: 'water\nsalt', yield: '4 bowls', duration: '45', content: 'Boil' }
};

describe('changing a post’s type', () => {
	test('a change that loses nothing says nothing', () => {
		expect(convertFields('note', 'article', { content: 'Hello', category: 'web', slug: 'hello' })).toEqual({ fields: { content: 'Hello', category: 'web', slug: 'hello', format: 'text' }, notes: [] });
		expect(convertFields('reply', 'bookmark', SAMPLES.reply)).toEqual({ fields: { 'bookmark-of': 'https://a.example/post', content: 'Agreed', format: 'text' }, notes: [] });
		expect(convertFields('bookmark', 'read', SAMPLES.bookmark).fields).toMatchObject({ 'cite-name': 'A page', 'cite-url': 'https://a.example/', content: 'Worth it' });
		expect(convertFields('bookmark', 'collection', SAMPLES.bookmark)).toMatchObject({ fields: { name: 'A page', children: ['https://a.example/'] }, notes: [] });
		expect(convertFields('like', 'repost', SAMPLES.like)).toEqual({ fields: { 'repost-of': 'https://a.example/post', format: 'text' }, notes: [] });
		expect(convertFields('note', 'note', SAMPLES.note).notes).toEqual([]);
	});

	test('what has no field goes in the text, and the change says so', () => {
		expect(convertFields('article', 'note', SAMPLES.article)).toEqual({
			fields: { content: 'A title\n\nBody', format: 'markdown' },
			notes: ['The title becomes the first line of the text.', 'The summary is removed.']
		});
		expect(convertFields('quotation', 'note', SAMPLES.quotation)).toEqual({
			fields: { 'in-reply-to': 'https://a.example/play', content: 'The play\n\n> To be\n>\n> — Hamlet\n\nStill good', format: 'text' },
			notes: ['The title becomes the first line of the text.', 'The quotation becomes a block quote in the text.']
		});
		expect(convertFields('collection', 'bookmark', SAMPLES.collection)).toEqual({
			fields: { name: 'Links', 'bookmark-of': 'https://a.example/1', content: '- https://a.example/2\n- https://a.example/3', format: 'text' },
			notes: ['The other 2 links become a list at the end of the text.']
		});
		expect(convertFields('recipe', 'article', SAMPLES.recipe)).toMatchObject({ fields: { name: 'Soup', content: '- water\n- salt\n\nBoil' }, notes: ['The ingredients become a list in the text.', 'The yield is removed.', 'The duration is removed.'] });
		expect(convertFields('article', 'note', { ...SAMPLES.article, format: 'html', content: '<p>Body</p>' }).fields.content).toBe('<p>A title</p>\n\n<p>Body</p>');
	});

	test('what the new type cannot hold is left out, and the change says so', () => {
		expect(convertFields('photo', 'like', SAMPLES.photo)).toEqual({ fields: {}, notes: ['The photo is removed.', 'The text is removed.'] });
		expect(convertFields('article', 'like', SAMPLES.article).notes).toEqual(['The title is removed.', 'The summary is removed.', 'The text is removed.']);
		expect(convertFields('review', 'article', SAMPLES.review)).toMatchObject({ fields: { name: 'A film', content: 'Good\n\nhttps://a.example/film' }, notes: ['The link moves to the end of the text.', 'The rating is removed.', 'The headline is removed.'] });
		expect(convertFields('itinerary', 'note', SAMPLES.itinerary).notes).toEqual(['The leg of the trip is removed.']);
		expect(convertFields('article', 'note', { name: 'T', content: 'x', featured: 'https://a.example/a.jpg' })).toMatchObject({ fields: { content: 'T\n\nx' }, notes: expect.arrayContaining(['It no longer has a main image.']) });
		expect(convertFields('video', 'note', SAMPLES.video).notes).toEqual(['The video is removed.']);
		expect(convertFields('rsvp', 'reply', SAMPLES.rsvp)).toMatchObject({ fields: { 'in-reply-to': 'https://a.example/event' }, notes: ['The RSVP is removed.'] });
	});

	test('places and locations find each other', () => {
		expect(convertFields('note', 'checkin', SAMPLES.note)).toEqual({ fields: { 'venue-name': 'Brooklyn', content: 'Hello', format: 'text' }, notes: [] });
		expect(convertFields('checkin', 'note', SAMPLES.checkin)).toEqual({ fields: { location: 'Cafe', 'in-reply-to': 'https://cafe.example/', format: 'text' }, notes: ['The coordinates are removed.', 'The address is removed.'] });
		expect(convertFields('checkin', 'venue', SAMPLES.checkin)).toEqual({ fields: { name: 'Cafe', 'venue-url': 'https://cafe.example/', locality: 'Brooklyn', location: 'geo:40.7,-73.9', format: 'text' }, notes: [] });
		expect(convertFields('event', 'checkin', SAMPLES.event)).toMatchObject({ fields: { 'venue-name': 'The Hall', content: 'Party' }, notes: ['The title becomes the first line of the text.', 'The start time is removed.', 'The end time is removed.'] });
		expect(convertFields('note', 'event', SAMPLES.note).fields).toMatchObject({ 'location-name': 'Brooklyn' });
		expect(convertFields('note', 'bookmark', SAMPLES.note).notes).toEqual(['The location is removed.']);
	});

	test('a note that opens with a block quote becomes a quotation of it', () => {
		expect(convertFields('bookmark', 'quotation', { 'bookmark-of': 'https://a.example/', name: 'A page', content: '> First line\n> second\n\nMy thought' }).fields)
			.toMatchObject({ quote: 'First line\nsecond', content: 'My thought', 'cite-name': 'A page', 'cite-url': 'https://a.example/' });
	});

	test('every type changes to every other without throwing, and never invents a field the new type lacks', () => {
		for (const from of kinds) for (const to of kinds) {
			const { fields, notes } = convertFields(from, to, SAMPLES[from]);
			expect(notes.every(note => /^[A-Z0-9].*\.$/.test(note))).toBe(true);
			// Whatever is carried must be something the new type's form reads back.
			if (from !== to) expect(Object.keys(fields).every(key => ['content', 'format', 'category', 'slug', 'published', 'syndicate-to', 'photo', 'photo-alt', 'location', ...Object.keys(SAMPLES[to]), 'name', 'cite-author', 'cite-url', 'cite-name', 'item-url', 'venue-url', 'in-reply-to', 'quote', 'children', 'street-address', 'locality', 'region', 'country-name', 'duration', 'summary', 'location-name'].includes(key))).toBe(true);
		}
	});
});

describe('a stored post as the composer holds it', () => {
	test('reading a post back gives the form that wrote it', () => {
		for (const kind of kinds) {
			const typed = { ...SAMPLES[kind], format: SAMPLES[kind].format ?? 'text' };
			const entry = entryFromFields(kind, typed, zone);
			expect(entryFromFields(kind, fieldsFromProperties(kind, entry.properties), zone)).toEqual(entry);
		}
	});

	test('a type change touches only what it alters', () => {
		const stored = { content: ['Hello'], location: [{ type: ['h-card'], properties: { name: ['Brooklyn'], locality: ['New York'] } }], photo: [{ value: 'https://files.example/a.jpg', alt: 'A cat' }], syndication: ['https://bsky.app/profile/x/post/1'], name: ['A title'], video: ['https://files.example/a.mp4'] };
		// The title a note was never asked for becomes the article's; the fuller location and the photo are left as stored.
		const article = retypeOperations(stored, 'note', 'article', zone);
		expect([article.replace, article.delete]).toEqual([undefined, undefined]);
		const like = retypeOperations({ ...stored, 'like-of': ['https://a.example/post'] }, 'note', 'like', zone);
		expect(like.replace).toBeUndefined();
		expect(like.delete?.sort()).toEqual(['content', 'location', 'name', 'photo']);
		expect(retypeOperations({ 'bookmark-of': ['https://a.example/'], name: ['A page'], content: ['Worth it'], 'p3k-content-type': ['text/markdown'] }, 'bookmark', 'reply', zone))
			.toMatchObject({ replace: { 'in-reply-to': ['https://a.example/'], content: ['A page\n\nWorth it'] }, delete: ['name', 'bookmark-of'] });
		expect(() => retypeOperations({ content: ['Hello'] }, 'note', 'like', zone)).toThrow('Like of needs a URL.');
		expect(storedKind('notes/2026-11-06-a.md')).toBe('note');
		expect(storedKind('media/2026-11-06-a.md')).toBeUndefined();
	});
});

describe('Micropub mp-post-type', () => {
	const url = 'https://example.com/2026/11/06/hello/';
	test('files the post under its new type at the same address', async () => {
		const app = setup();
		await app.send({ type: ['h-entry'], properties: { content: ['Hello'], 'mp-slug': ['hello'] } });
		expect([...app.files.keys()]).toEqual(['notes/2026-11-06-hello.md']);
		const response = await app.send({ action: 'update', url, replace: { name: ['A title'] }, 'mp-post-type': ['article'] });
		expect(response.status).toBe(204);
		expect([...app.files.keys()]).toEqual(['articles/2026-11-06-hello.md']);
		const source = await (await app.query(`q=source&url=${encodeURIComponent(url)}`)).json() as { type: string[]; properties: Record<string, unknown[]> };
		expect(source.properties).toMatchObject({ name: ['A title'], content: ['Hello'] });
		expect(source.properties.published).toEqual(readDocument(app.files.get('articles/2026-11-06-hello.md')!.content).properties.published);
	});

	test('changes the microformat root with the type', async () => {
		const app = setup();
		await app.send({ type: ['h-entry'], properties: { content: ['Come along'], name: ['Party'], 'mp-slug': ['hello'] } });
		expect((await app.send({ action: 'update', url, replace: { start: ['2026-12-01T19:00:00-05:00'] }, 'mp-post-type': ['event'] })).status).toBe(204);
		const source = await (await app.query(`q=source&url=${encodeURIComponent(url)}`)).json() as { type: string[] };
		expect([...app.files.keys()]).toEqual(['events/2026-11-06-hello.md']);
		expect(source.type).toEqual(['h-event']);
	});

	test('refuses a type the post lacks the properties for, and unknown types', async () => {
		const app = setup();
		await app.send({ type: ['h-entry'], properties: { content: ['Hello'], 'mp-slug': ['hello'] } });
		const missing = await app.send({ action: 'update', url, 'mp-post-type': ['bookmark'] });
		expect(missing.status).toBe(400);
		expect(await missing.json()).toMatchObject({ error_description: 'Missing bookmark-of for bookmark' });
		expect((await app.send({ action: 'update', url, 'mp-post-type': ['poem'] })).status).toBe(400);
		expect([...app.files.keys()]).toEqual(['notes/2026-11-06-hello.md']);
		// The type it already is changes nothing.
		const writes = app.writes();
		expect((await app.send({ action: 'update', url, 'mp-post-type': ['note'] })).status).toBe(204);
		expect(app.writes()).toBe(writes);
	});

	test('moves with a new slug in the same update', async () => {
		const app = setup();
		await app.send({ type: ['h-entry'], properties: { content: ['Hello'], 'mp-slug': ['hello'] } });
		const response = await app.send({ action: 'update', url, replace: { 'like-of': ['https://a.example/post'] }, delete: ['content'], 'mp-post-type': ['like'], 'mp-slug': ['liked'] });
		expect(response.status).toBe(201);
		expect(response.headers.get('Location')).toBe('https://example.com/2026/11/06/liked/');
		expect([...app.files.keys()]).toEqual(['likes/2026-11-06-liked.md']);
	});
});
