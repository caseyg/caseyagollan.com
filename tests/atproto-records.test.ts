import { expect, test } from 'bun:test';
import { ATPROTO_DID, atprotoEventUri, isEventRecord, isRsvpRecord, PUBLICATION_RKEY, PUBLICATION_URI, documentUri, isBookmarkRecord, isStandardDocument, recordKey, tid } from '../src/lib/atproto';
import { standardSiteCard, syncAtprotoRecords, type PlannedWrite } from '../src/lib/server/publishing/atproto-records';
import { publicationForPost } from '../src/lib/server/publishing/publication';
import { syndicate, type SyndicationConfig } from '../src/lib/server/publishing/syndication';
import { processAtproto, processPublishing, syndicationOnce } from '../src/lib/server/publishing/delivery';
import type { PublishingConfig } from '../src/lib/server/publishing/micropub';
import type { DeliveryEvent } from '../src/lib/server/publishing/outbox';
import { parsePost } from '../src/lib/server/parse-post';

const article = parsePost('---\ndate: 2026-11-14T20:00:00-05:00\ntitle: 2026-11-14 Changelog\nsummary: A composer at /new.\ncategory: changelog\n---\nWrote a composer.', 'articles', '2026-11-14-changelog.md');
const bookmark = parsePost('---\ndate: 2026-11-13T10:04:13-05:00\ntitle: Against disliteracy\nbookmarkOf: https://aworkinglibrary.com/writing/against-disliteracy\ncategory:\n  - reading\n---\nGood one.', 'bookmarks', '2026-11-13-against-disliteracy.md');
const account = { service: 'https://bsky.social', identifier: 'caseyagollan.com', password: 'secret' };
const config: SyndicationConfig = { bluesky: account, atproto: true };
const KEY = /^[234567abcdefghij][234567abcdefghijklmnopqrstuvwxyz]{12}$/;

function memoryBucket() {
	const files = new Map<string, { etag: string; data: string }>(); let revision = 0;
	const bucket = {
		async get(key: string) { const file = files.get(key); return file ? { etag: file.etag, json: async () => JSON.parse(file.data) } : null; },
		async put(key: string, data: string, options?: any) { const current = files.get(key); const cond = options?.onlyIf; if (cond?.etagMatches && current?.etag !== cond.etagMatches || cond?.etagDoesNotMatch === '*' && current) return null; const result = { etag: String(++revision), data }; files.set(key, result); return result; }
	} as unknown as R2Bucket;
	return { bucket, files };
}
/** A fake PDS and PLC directory: records calls, answers sign-in, blob uploads, writes and reads. */
function pds(did = ATPROTO_DID, existing: { rkey: string; subject: string }[] = []) {
	const calls: { method: string; body?: any }[] = [];
	const fetcher = async (url: string, init?: RequestInit) => {
		if (url.endsWith('/author-avatar.webp')) return new Response(new Uint8Array([1, 2, 3]), { headers: { 'content-type': 'image/webp' } });
		if (url.startsWith('https://plc.directory/')) return Response.json({ id: url.slice('https://plc.directory/'.length), alsoKnownAs: ['at://caseyagollan.com'], service: [{ id: '#atproto_pds', type: 'AtprotoPersonalDataServer', serviceEndpoint: 'https://pds.example' }] });
		const method = new URL(url).pathname.replace('/xrpc/', '');
		const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
		calls.push({ method, body });
		if (method === 'com.atproto.server.createSession') return Response.json({ did, handle: 'caseyagollan.com', accessJwt: 'token' });
		if (method === 'com.atproto.repo.uploadBlob') return Response.json({ blob: { $type: 'blob', ref: { $link: 'bafyicon' }, mimeType: 'image/webp', size: 3 } });
		if (method === 'com.atproto.repo.getRecord' && url.includes('calendar.event')) return Response.json({ uri: `at://did:plc:rb2azdxlnr2dwpuzhwdro7q2/community.lexicon.calendar.event/3n44qsqvwq2oy`, cid: 'bafyevent' });
		if (method === 'com.atproto.repo.getRecord') return Response.json({ uri: `at://${did}/app.bsky.feed.post/3mzoozs6d4tqh`, cid: 'bafypost' });
		if (method === 'com.atproto.repo.listRecords') return Response.json({ records: existing.map(record => ({ uri: `at://${did}/community.lexicon.bookmarks.bookmark/${record.rkey}`, value: { subject: record.subject } })) });
		if (method === 'com.atproto.repo.putRecord') return Response.json({ uri: `at://${did}/${body.collection}/${body.rkey}`, cid: `bafy${calls.length}` });
		return Response.json({});
	};
	return { calls, fetcher, writes: () => calls.filter(call => call.method === 'com.atproto.repo.putRecord').map(call => call.body) };
}

test('record keys are valid TIDs fixed by the post, and survive a rename', () => {
	expect(PUBLICATION_RKEY).toMatch(KEY);
	expect(PUBLICATION_URI).toBe(`at://${ATPROTO_DID}/site.standard.publication/${PUBLICATION_RKEY}`);
	expect(tid(0n, 0)).toBe('2222222222222');
	const key = recordKey(article);
	expect(key).toMatch(KEY);
	expect(recordKey({ ...article })).toBe(key);
	// Renamed: the first address still names the record.
	expect(recordKey({ ...article, slug: 'renamed', previousUrls: ['/2026/11/14/changelog/'] })).toBe(key);
	expect(recordKey({ ...article, slug: 'other' })).not.toBe(key);
	expect(documentUri(article)).toBe(`at://${ATPROTO_DID}/site.standard.document/${key}`);
});

test('only public titled articles are documents, and only public bookmarks of web pages are bookmarks', async () => {
	expect(isStandardDocument(article)).toBe(true);
	expect(isStandardDocument({ ...article, title: undefined })).toBe(false);
	expect(isStandardDocument({ ...article, draft: true })).toBe(false);
	expect(isStandardDocument({ ...article, type: 'note' })).toBe(false);
	expect(isBookmarkRecord(bookmark)).toBe(true);
	expect(isBookmarkRecord({ ...bookmark, bookmarkOf: 'mailto:someone@example.com' })).toBe(false);
	expect(isBookmarkRecord({ ...bookmark, draft: true })).toBe(false);
	const publication = await publicationForPost(article);
	expect(publication.document).toEqual({ rkey: recordKey(article), path: '/2026/11/14/changelog/', title: '2026-11-14 Changelog', description: 'A composer at /new.', tags: ['changelog'], publishedAt: '2026-11-15T01:00:00.000Z', textContent: 'Wrote a composer.', markdown: 'Wrote a composer.' });
	expect(publication.bookmark).toBeUndefined();
	expect((await publicationForPost(bookmark)).bookmark).toEqual({ rkey: recordKey(bookmark), subject: 'https://aworkinglibrary.com/writing/against-disliteracy', createdAt: '2026-11-13T15:04:13.000Z', tags: ['reading'] });
	const note = await publicationForPost(parsePost('---\ndate: 2026-11-14T20:00:00-05:00\n---\nHi', 'notes', '2026-11-14-hi.md'));
	expect(note.document).toBeUndefined();
	expect(note.bookmark).toBeUndefined();
});

test('sync writes the publication once and each record when it changes, then removes gone ones', async () => {
	const { bucket } = memoryBucket(); const server = pds();
	const publication = await publicationForPost(article);
	const saved = await publicationForPost(bookmark);
	expect(await syncAtprotoRecords(bucket, account, [publication, saved], { fetcher: server.fetcher, imageFetcher: server.fetcher })).toEqual({ publication: true, documents: 1, bookmarks: 1, events: 0, rsvps: 0, removed: 0 });
	const [site, document, mark] = server.writes();
	expect(site).toMatchObject({ repo: ATPROTO_DID, collection: 'site.standard.publication', rkey: PUBLICATION_RKEY, record: { url: 'https://caseyagollan.com', name: 'Casey Gollan', icon: { ref: { $link: 'bafyicon' } } } });
	expect(site.validate).toBeUndefined();
	expect(document).toMatchObject({ collection: 'site.standard.document', rkey: publication.document!.rkey, record: { $type: 'site.standard.document', site: PUBLICATION_URI, path: '/2026/11/14/changelog/', title: '2026-11-14 Changelog', textContent: 'Wrote a composer.', content: { $type: 'at.markpub.markdown', flavor: 'gfm', text: { $type: 'at.markpub.text', markdown: 'Wrote a composer.' } }, publishedAt: '2026-11-15T01:00:00.000Z' } });
	expect(mark).toEqual({ repo: ATPROTO_DID, collection: 'community.lexicon.bookmarks.bookmark', rkey: saved.bookmark!.rkey, record: { $type: 'community.lexicon.bookmarks.bookmark', subject: 'https://aworkinglibrary.com/writing/against-disliteracy', createdAt: '2026-11-13T15:04:13.000Z', tags: ['reading'] } });
	// Nothing posts to a timeline.
	expect(server.writes().some(write => write.collection === 'app.bsky.feed.post')).toBe(false);

	// Nothing changed: no sign-in at all.
	const before = server.calls.length;
	expect(await syncAtprotoRecords(bucket, account, [publication, saved], { fetcher: server.fetcher })).toEqual({ publication: false, documents: 0, bookmarks: 0, events: 0, rsvps: 0, removed: 0 });
	expect(server.calls.length).toBe(before);

	// Syndicated since: the document is written again with its Bluesky post.
	const linked = { ...publication, document: { ...publication.document!, bskyPost: 'https://bsky.app/profile/caseyagollan.com/post/3mzoozs6d4tqh' } };
	expect((await syncAtprotoRecords(bucket, account, [linked, saved], { fetcher: server.fetcher })).documents).toBe(1);
	expect(server.writes().at(-1).record.bskyPostRef).toEqual({ uri: `at://${ATPROTO_DID}/app.bsky.feed.post/3mzoozs6d4tqh`, cid: 'bafypost' });
	expect(server.writes().filter(write => write.collection === 'site.standard.publication')).toHaveLength(1);

	expect((await syncAtprotoRecords(bucket, account, [], { fetcher: server.fetcher })).removed).toBe(2);
	expect(server.calls.filter(call => call.method === 'com.atproto.repo.deleteRecord').map(call => call.body.collection)).toEqual(['site.standard.document', 'community.lexicon.bookmarks.bookmark']);
});

test('a page another app already bookmarked is left alone', async () => {
	const { bucket } = memoryBucket();
	const server = pds(ATPROTO_DID, [{ rkey: '3n4ogmsqugi2i', subject: 'https://aworkinglibrary.com/writing/against-disliteracy/' }]);
	const result = await syncAtprotoRecords(bucket, account, [await publicationForPost(bookmark)], { fetcher: server.fetcher, imageFetcher: server.fetcher });
	expect(result.bookmarks).toBe(0);
	expect(server.writes().map(write => write.collection)).toEqual(['site.standard.publication']);
	// Not read again on the next run, and never deleted.
	const listed = server.calls.filter(call => call.method === 'com.atproto.repo.listRecords').length;
	expect((await syncAtprotoRecords(bucket, account, [], { fetcher: server.fetcher })).removed).toBe(0);
	expect(server.calls.filter(call => call.method === 'com.atproto.repo.listRecords')).toHaveLength(listed);
});

test('a dry run signs in to nothing and writes nothing', async () => {
	const server = pds(); const planned: PlannedWrite[] = [];
	const empty = { get: async () => null, put: async () => { throw new Error('wrote'); } } as unknown as R2Bucket;
	const result = await syncAtprotoRecords(empty, account, [await publicationForPost(article), await publicationForPost(bookmark)], { dryRun: true, fetcher: server.fetcher, onWrite: write => planned.push(write) });
	expect(result).toEqual({ publication: true, documents: 1, bookmarks: 1, events: 0, rsvps: 0, removed: 0 });
	expect(planned.map(write => write.collection)).toEqual(['site.standard.publication', 'site.standard.document', 'community.lexicon.bookmarks.bookmark']);
	expect(server.calls.map(call => call.method)).not.toContain('com.atproto.server.createSession');
	expect(server.writes()).toHaveLength(0);
});

test('never writes records to another account', async () => {
	const { bucket } = memoryBucket(); const server = pds('did:plc:someoneelse');
	await expect(syncAtprotoRecords(bucket, account, [await publicationForPost(article)], { fetcher: server.fetcher, imageFetcher: server.fetcher })).rejects.toMatchObject({ retryable: false });
	expect(server.writes()).toHaveLength(0);
});

test('an article’s Bluesky post carries a card naming its document and publication', async () => {
	const { bucket } = memoryBucket(); const server = pds();
	const publication = await publicationForPost(article);
	const card = await standardSiteCard(bucket, account, publication, { fetcher: server.fetcher, imageFetcher: server.fetcher });
	expect(card.associatedRefs?.map(ref => ref.uri)).toEqual([documentUri(article), PUBLICATION_URI]);
	await syndicate('bluesky', { url: publication.url, text: publication.text, title: publication.title, published: publication.published, idempotencyKey: 'stable', card }, config, server.fetcher);
	const post = server.writes().at(-1);
	expect(post.collection).toBe('app.bsky.feed.post');
	expect(post.record.embed).toEqual({ $type: 'app.bsky.embed.external', external: { uri: 'https://caseyagollan.com/2026/11/14/changelog/', title: '2026-11-14 Changelog', description: 'A composer at /new.', associatedRefs: card.associatedRefs } });
});

test('automatic sends add the card only when switched on, and fall back to a plain card', async () => {
	const publication = await publicationForPost(article);
	const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['bluesky'], text: publication.text, title: publication.title, published: publication.published, document: publication.document };
	// Records off: the article still gets a plain card, and nothing but the post is written.
	const off = pds();
	await syndicationOnce(memoryBucket().bucket, event, 'bluesky', { bluesky: account }, off.fetcher, () => 0);
	expect(off.writes().map(write => write.collection)).toEqual(['app.bsky.feed.post']);
	expect(off.writes()[0].record.embed).toEqual({ $type: 'app.bsky.embed.external', external: { uri: publication.url, title: '2026-11-14 Changelog', description: 'A composer at /new.' } });

	const broken = pds('did:plc:someoneelse');
	await syndicationOnce(memoryBucket().bucket, event, 'bluesky', config, broken.fetcher, () => 0);
	const post = broken.writes().at(-1);
	expect(post.collection).toBe('app.bsky.feed.post');
	expect(post.record.embed.external).toEqual({ uri: publication.url, title: '2026-11-14 Changelog', description: 'A composer at /new.' });
	// A note has no card.
	const notes = pds();
	await syndicationOnce(memoryBucket().bucket, { ...event, document: undefined }, 'bluesky', config, notes.fetcher, () => 0);
	expect(notes.writes().map(write => write.collection)).toEqual(['app.bsky.feed.post']);
});

const event = parsePost('---\ndate: 2026-12-01T09:00:00-05:00\ntitle: Zine cataloging meetup\nstart: 2026-12-16T13:00:00-06:00\nend: 2026-12-16T14:00:00-06:00\nlocation:\n  - type: [h-card]\n    properties:\n      name: [Barnard Zine Library]\n      street-address: [3009 Broadway]\n      locality: [New York]\n      region: [NY]\n      country-name: [US]\n      latitude: ["40.8090"]\n      longitude: ["-73.9637"]\n---\nCome by.', 'events', '2026-12-01-zine-cataloging-meetup.md');
const rsvp = (to: string, answer = 'yes') => parsePost(`---\ndate: 2026-12-02T10:00:00-05:00\ninReplyTo: ${to}\nrsvp:\n  - ${answer}\n---\nSee you there.`, 'rsvps', `2026-12-02-${answer}.md`);

test('with records off, an article’s card carries its main picture, uploaded as the thumb', async () => {
	const pictured = parsePost('---\ndate: 2026-11-14T20:00:00-05:00\ntitle: Pictured\nfeatured:\n  - https://files.caseyagollan.com/publishing/cover.jpg\n---\nText.', 'articles', '2026-11-14-pictured.md');
	const publication = await publicationForPost(pictured);
	const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['bluesky'], text: publication.text, title: publication.title, published: publication.published, document: publication.document };
	const server = pds();
	const jpeg = new Uint8Array([255, 216, 255, 224, 0, 16]);
	const fetcher = async (url: string, init?: RequestInit) => url.endsWith('/cover.jpg') ? new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }) : server.fetcher(url, init);
	await syndicationOnce(memoryBucket().bucket, event, 'bluesky', { bluesky: account }, server.fetcher, () => 0, undefined, { sources: { fetcher } });
	const post = server.writes().at(-1);
	expect(post.record.embed.external).toMatchObject({ uri: publication.url, title: 'Pictured', thumb: { ref: { $link: 'bafyicon' } } });
	expect(server.writes().map(write => write.collection)).toEqual(['app.bsky.feed.post']);

	// A picture that can't be read: the card goes out without one.
	const missing = pds();
	await syndicationOnce(memoryBucket().bucket, event, 'bluesky', { bluesky: account }, missing.fetcher, () => 0, undefined, { sources: { fetcher: async () => new Response('', { status: 404 }) } });
	expect(missing.writes().at(-1).record.embed.external.thumb).toBeUndefined();
});

test('event posts become calendar events, with their time and place', async () => {
	expect(isEventRecord({ ...event, type: 'event' })).toBe(true);
	const publication = await publicationForPost({ ...event, type: 'event' });
	expect(publication.event).toMatchObject({
		rkey: recordKey(event), name: 'Zine cataloging meetup', createdAt: '2026-12-01T14:00:00.000Z',
		startsAt: '2026-12-16T19:00:00.000Z', endsAt: '2026-12-16T20:00:00.000Z', mode: 'community.lexicon.calendar.event#inperson', status: 'community.lexicon.calendar.event#scheduled',
		locations: [
			{ $type: 'community.lexicon.location.address', country: 'US', name: 'Barnard Zine Library', street: '3009 Broadway', locality: 'New York', region: 'NY' },
			{ $type: 'community.lexicon.location.geo', latitude: '40.8090', longitude: '-73.9637', name: 'Barnard Zine Library' }
		],
		uris: [{ uri: publication.url, name: 'On caseyagollan.com' }]
	});
});

test('an event with a place and a link is hybrid; one without a start is planned', async () => {
	const both = parsePost('---\ndate: 2026-12-01T09:00:00-05:00\ntitle: Reading group\nlocation:\n  - type: [h-card]\n    properties:\n      name: [Library]\n      locality: [New York]\n      country-name: [US]\n      url: [https://meet.example/reading]\n---\nJoin.', 'events', '2026-12-01-reading-group.md');
	const record = (await publicationForPost({ ...both, type: 'event' })).event!;
	expect(record.mode).toBe('community.lexicon.calendar.event#hybrid');
	expect(record.status).toBe('community.lexicon.calendar.event#planned');
	expect(record.locations?.at(-1)).toEqual({ $type: 'community.lexicon.calendar.event#uri', uri: 'https://meet.example/reading', name: 'Library' });
});

test('documents carry plain text, the Markdown with whole links, a cover image, and fit the lexicon’s lengths', async () => {
	const long = parsePost(`---\ndate: 2026-11-14T20:00:00-05:00\ntitle: ${'Long '.repeat(150)}\nfeatured:\n  - https://files.caseyagollan.com/publishing/cover.jpg\ncategory: ${'t'.repeat(200)}\n---\n> A quote with \`code\` and ~~struck~~ words.\n\n- one\n- [two](/2026/11/13/two/)\n\n---\n\n![A picture](/images/a.png)`, 'articles', '2026-11-14-long.md');
	const document = (await publicationForPost(long)).document!;
	expect([...new Intl.Segmenter().segment(document.title)].length).toBeLessThanOrEqual(500);
	expect(document.title.endsWith('…')).toBe(true);
	expect([...new Intl.Segmenter().segment(document.tags![0])].length).toBe(128);
	expect(document.textContent).toBe('A quote with code and struck words.\n\n• one\n• two');
	expect(document.markdown).toContain('[two](https://caseyagollan.com/2026/11/13/two/)');
	expect(document.markdown).toContain('![A picture](https://caseyagollan.com/images/a.png)');
	expect(document.cover).toEqual({ url: 'https://files.caseyagollan.com/publishing/cover.jpg' });

	const { bucket } = memoryBucket(); const server = pds();
	const jpeg = new Uint8Array([255, 216, 255, 224, 0, 16]);
	const images = async (url: string, init?: RequestInit) => url.endsWith('/cover.jpg') ? new Response(jpeg, { headers: { 'content-type': 'image/jpeg' } }) : server.fetcher(url, init);
	await syncAtprotoRecords(bucket, account, [await publicationForPost(long)], { fetcher: server.fetcher, imageFetcher: images });
	const written = server.writes().find(write => write.collection === 'site.standard.document');
	expect(written.record.coverImage).toEqual({ $type: 'blob', ref: { $link: 'bafyicon' }, mimeType: 'image/webp', size: 3 });
	// The card reuses the uploaded cover as its picture instead of uploading it again.
	const uploads = server.calls.filter(call => call.method === 'com.atproto.repo.uploadBlob').length;
	const card = await standardSiteCard(bucket, account, await publicationForPost(long), { fetcher: server.fetcher, imageFetcher: images });
	expect(card.thumb).toEqual(written.record.coverImage);
	expect(server.calls.filter(call => call.method === 'com.atproto.repo.uploadBlob').length).toBe(uploads);
});

test('a cover that can’t be read leaves the document without one', async () => {
	const pictured = parsePost('---\ndate: 2026-11-14T20:00:00-05:00\ntitle: Pictured\nfeatured:\n  - https://files.caseyagollan.com/publishing/gone.jpg\n---\nText.', 'articles', '2026-11-14-pictured.md');
	const { bucket } = memoryBucket(); const server = pds();
	const missing = async (url: string, init?: RequestInit) => url.endsWith('/gone.jpg') ? new Response('', { status: 404 }) : server.fetcher(url, init);
	expect((await syncAtprotoRecords(bucket, account, [await publicationForPost(pictured)], { fetcher: server.fetcher, imageFetcher: missing })).documents).toBe(1);
	expect(server.writes().find(write => write.collection === 'site.standard.document').record.coverImage).toBeUndefined();
});

test('RSVPs become calendar RSVPs only when their event is a record', async () => {
	expect(isRsvpRecord(rsvp('https://example.com/event'))).toBe(true);
	expect(isRsvpRecord(rsvp('https://example.com/event', 'perhaps'))).toBe(false);
	expect(atprotoEventUri('https://smokesignal.events/did:plc:rb2azdxlnr2dwpuzhwdro7q2/3n44qsqvwq2oy')).toBe('at://did:plc:rb2azdxlnr2dwpuzhwdro7q2/community.lexicon.calendar.event/3n44qsqvwq2oy');
	expect(atprotoEventUri('https://example.com/event')).toBeUndefined();
	const { bucket } = memoryBucket(); const server = pds();
	const own = await publicationForPost({ ...event, type: 'event' });
	const items = await Promise.all([
		rsvp(own.url),
		rsvp('https://smokesignal.events/did:plc:rb2azdxlnr2dwpuzhwdro7q2/3n44qsqvwq2oy', 'maybe'),
		rsvp('https://ala-events.zoom.us/webinar/register/WN_x', 'no')
	].map(post => publicationForPost(post)));
	expect(await syncAtprotoRecords(bucket, account, [own, ...items], { fetcher: server.fetcher, imageFetcher: server.fetcher })).toEqual({ publication: true, documents: 0, bookmarks: 0, events: 1, rsvps: 2, removed: 0 });
	const written = server.writes().filter(write => write.collection === 'community.lexicon.calendar.rsvp').map(write => write.record);
	expect(written).toEqual([
		{ $type: 'community.lexicon.calendar.rsvp', subject: { uri: `at://${ATPROTO_DID}/community.lexicon.calendar.event/${own.event!.rkey}`, cid: expect.any(String) }, status: 'community.lexicon.calendar.rsvp#going', createdAt: '2026-12-02T15:00:00.000Z' },
		{ $type: 'community.lexicon.calendar.rsvp', subject: { uri: 'at://did:plc:rb2azdxlnr2dwpuzhwdro7q2/community.lexicon.calendar.event/3n44qsqvwq2oy', cid: 'bafyevent' }, status: 'community.lexicon.calendar.rsvp#interested', createdAt: '2026-12-02T15:00:00.000Z' }
	]);
});

test('an event already answered from another app is left alone', async () => {
	const { bucket } = memoryBucket();
	const server = pds(ATPROTO_DID, [{ rkey: '3n47n3lvdesyv', subject: 'at://did:plc:rb2azdxlnr2dwpuzhwdro7q2/community.lexicon.calendar.event/3n44qsqvwq2oy' }]);
	const answered = await publicationForPost(rsvp('at://did:plc:rb2azdxlnr2dwpuzhwdro7q2/community.lexicon.calendar.event/3n44qsqvwq2oy'));
	expect((await syncAtprotoRecords(bucket, account, [answered], { fetcher: server.fetcher, imageFetcher: server.fetcher })).rsvps).toBe(0);
	expect(server.writes().some(write => write.collection === 'community.lexicon.calendar.rsvp')).toBe(false);
});

test('the records sync reads a manifest past the 1 MB default for public pages', async () => {
	const publication = await publicationForPost(article);
	// The real transport with its limits, over a stubbed network.
	const server = pds();
	const padding = 'x'.repeat(1_500_000);
	const real = globalThis.fetch;
	globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
		const url = String(input);
		if (url.startsWith('https://cloudflare-dns.com/')) return Response.json({ Status: 0, Answer: [{ type: 1, data: '104.16.0.1' }] });
		if (url.endsWith('/publishing.json')) return Response.json({ version: 1, publications: [{ ...publication, text: padding }] });
		return server.fetcher(url, init);
	}) as typeof fetch;
	try {
		const { bucket } = memoryBucket();
		const result = await processAtproto({ me: 'https://caseyagollan.com/', state: bucket, syndication: config } as unknown as PublishingConfig);
		expect(result).toMatchObject({ publication: true, documents: 1 });
	} finally { globalThis.fetch = real; }
});

test('the delivery scan reads a manifest past the 1 MB default too', async () => {
	const publication = await publicationForPost(article);
	const real = globalThis.fetch;
	globalThis.fetch = (async (input: RequestInfo | URL) => {
		const url = String(input);
		if (url.startsWith('https://cloudflare-dns.com/')) return Response.json({ Status: 0, Answer: [{ type: 1, data: '104.16.0.1' }] });
		return Response.json({ version: 1, publications: [{ ...publication, text: 'x'.repeat(1_500_000) }] });
	}) as typeof fetch;
	try {
		const { bucket, files } = memoryBucket();
		await bucket.put('private/settings/delivery.json', JSON.stringify({ on: true }));
		await processPublishing({ me: 'https://caseyagollan.com/', state: Object.assign(bucket, { list: async () => ({ objects: [], truncated: false }) }), syndication: {} } as unknown as PublishingConfig).catch(() => undefined);
		expect(JSON.parse(files.get('private/publication-manifest.json')!.data).publications).toHaveLength(1);
	} finally { globalThis.fetch = real; }
});
