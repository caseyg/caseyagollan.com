import { expect, test } from 'bun:test';
import { editorSession, validateEditorSubmission, editorDestinations, sendEditorDrafts } from '../src/lib/server/publishing/syndication-editor';
import { syndicate } from '../src/lib/server/publishing/syndication';
import { syndicationOnce, syndicationReceiptKey } from '../src/lib/server/publishing/delivery';
import { parsePost } from '../src/lib/server/parse-post';
import { publicationForPost } from '../src/lib/server/publishing/publication';
import { readDocument } from '../src/lib/server/publishing/document';
import type { PublishingConfig } from '../src/lib/server/publishing/micropub';
import type { AuthRPC } from '../src/lib/server/indieauth/contracts';
import type { DeliveryEvent } from '../src/lib/server/publishing/outbox';

const markdown = '---\ndate: 2026-11-06T12:00:00-05:00\n---\nOriginal post';
const post = parsePost(markdown, 'notes', '2026-11-06-note.md');
function setup(source = markdown) {
 const rows = new Map<string, { etag: string; value: string }>(); let version = 0;
 const bucket = {
  async get(key: string) { const row = rows.get(key); return row ? { etag: row.etag, json: async () => JSON.parse(row.value) } : null; },
  async put(key: string, value: string, options?: { onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string } }) {
   const old = rows.get(key), condition = options?.onlyIf;
   if (condition?.etagMatches && old?.etag !== condition.etagMatches || condition?.etagDoesNotMatch === '*' && old) return null;
   const result = { etag: String(++version), value }; rows.set(key, result); return result;
  }
 } as unknown as R2Bucket;
 const config: PublishingConfig = { me: 'https://example.com/', owner: 'caseyg', repo: 'content', branch: 'main', token: 'fake-git', timeZone: 'America/New_York', introspectionEndpoint: 'https://example.com/auth/introspect', state: bucket,
  syndication: { mastodon: { instance: 'https://social.coop', token: 'fake' }, bluesky: { service: 'https://bsky.social', identifier: 'test', password: 'fake' } } };
 let content = source; let failWrite = false; let writes = 0;
 const gitFetch = (async (url: string, init: RequestInit) => {
  if (url.endsWith('/git/ref/heads/main')) return Response.json({ object: { sha: 'head' } });
  if (url.endsWith('/graphql')) {
   if (failWrite) throw Error('network');
   const input = JSON.parse(String(init.body)).variables.input;
   content = Buffer.from(input.fileChanges.additions[0].contents, 'base64').toString(); writes++;
   return Response.json({ data: { createCommitOnBranch: { commit: { oid: 'commit' } } } });
  }
  return Response.json({ type: 'file', path: post.filePath, sha: 'blob', encoding: 'base64', content: Buffer.from(content).toString('base64') });
 }) as typeof fetch;
 return { rows, bucket, config, gitFetch, content: () => content, writes: () => writes, failWrites: (value: boolean) => { failWrite = value; } };
}

test('owner sessions and CSRF reject unauthenticated, expired, and cross-origin submissions', async () => {
 const session = { csrf: 'secret', expiresAt: Date.now() + 60000 };
 const rpc = { invoke: async (_op: string, input: { token: string }) => input.token === 'owner' ? session : null } as unknown as AuthRPC;
 const env = { AUTH_ENABLED: 'true', AUTH_ORIGIN: 'https://example.com/', AUTH_STORE: {} as DurableObjectNamespace };
 expect(await editorSession(new Request('https://example.com/post'), env, rpc)).toBeNull();
 expect(await editorSession(new Request('https://example.com/post', { headers: { cookie: '__Host-indieauth-session=owner' } }), env, rpc)).toEqual(session);
 const request = new Request('https://example.com/post', { method: 'POST', headers: { origin: 'https://example.com' } });
 await expect(validateEditorSubmission(request, session, 'secret')).resolves.toBeUndefined();
 await expect(validateEditorSubmission(request, null, 'secret')).rejects.toMatchObject({ status: 401 });
 await expect(validateEditorSubmission(request, session, 'wrong')).rejects.toMatchObject({ status: 403 });
 await expect(validateEditorSubmission(new Request(request, { headers: { origin: 'null' } }), session, 'secret')).rejects.toMatchObject({ status: 403 });
 await expect(validateEditorSubmission(new Request(request, { headers: { origin: 'https://evil.example' } }), session, 'secret')).rejects.toMatchObject({ status: 403 });
});

test('existing links use exact provider origins and prevent sends', async () => {
 const app = setup();
 const existing = { ...post, syndication: ['https://bsky.app/profile/test/post/1', 'https://bsky.app.evil.example/post/1', 'https://social.coop/@caseyg/1'] };
 const destinations = await editorDestinations(app.config, existing);
 expect(destinations.map(d => d.links.length)).toEqual([1, 1]);
 const publication = await publicationForPost(existing, app.config.me);
 const message = await sendEditorDrafts(app.config, existing, publication.revision, ['bluesky', 'mastodon'], {}, { publicFetch: async () => { throw Error('must not send'); }, gitFetch: app.gitFetch });
 expect(message).toContain('already syndicated');
 expect(app.rows.size).toBe(0);
});

test('all drafts and source revision are validated before any send', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 let calls = 0;
 const dependencies = { publicFetch: async () => { calls++; return Response.json({}); }, gitFetch: app.gitFetch };
 await expect(sendEditorDrafts(app.config, post, 'stale', ['bluesky'], { bluesky: 'hello' }, dependencies)).rejects.toMatchObject({ status: 409 });
 await expect(sendEditorDrafts(app.config, post, publication.revision, ['bluesky', 'mastodon'], { bluesky: 'valid', mastodon: 'x'.repeat(501) }, dependencies)).rejects.toMatchObject({ status: 422 });
 await expect(sendEditorDrafts(app.config, post, publication.revision, ['unknown'], {}, dependencies)).rejects.toMatchObject({ status: 422 });
 await expect(sendEditorDrafts(app.config, { ...post, visibility: 'private' }, publication.revision, ['bluesky'], { bluesky: 'hello' }, dependencies)).rejects.toMatchObject({ status: 409 });
 expect(calls).toBe(0); expect(app.rows.size).toBe(0);
});

test('separate exact drafts write URLs to GitHub and repeat submissions do not resend', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const bodies: Record<string, unknown>[] = []; let mastodonText = '';
 const publicFetch = async (url: string, init?: RequestInit) => {
  if (url.endsWith('/api/v1/statuses')) { mastodonText = new URLSearchParams(String(init?.body)).get('status')!; return Response.json({ url: 'https://social.coop/@caseyg/123' }); }
  if (url.endsWith('createSession')) return Response.json({ did: 'did:plc:test', accessJwt: 'fake' });
  bodies.push(JSON.parse(String(init?.body))); return Response.json({});
 };
 const message = await sendEditorDrafts(app.config, post, publication.revision, ['bluesky', 'mastodon'], { bluesky: '🦋 Edited Bluesky', mastodon: 'Edited Mastodon' }, { publicFetch, gitFetch: app.gitFetch });
 expect(message).toContain('Bluesky sent'); expect(message).toContain('Mastodon sent');
 expect((bodies[0].record as { text: string; facets: unknown[] }).text).toBe('🦋 Edited Bluesky');
 expect((bodies[0].record as { facets: unknown[] }).facets).toEqual([]);
 expect(mastodonText).toBe('Edited Mastodon');
 expect(readDocument(app.content()).properties.syndication).toHaveLength(2); expect(app.writes()).toBe(1);
 await sendEditorDrafts(app.config, post, publication.revision, ['bluesky', 'mastodon'], {}, { publicFetch, gitFetch: app.gitFetch });
 expect(bodies.length).toBe(1); expect(app.writes()).toBe(1);
});

test('partial failure retains successful links; sync retries GitHub without sending checked destinations', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 app.failWrites(true); let sends = 0;
 const publicFetch = async (url: string) => {
  sends++; if (url.includes('bsky.social')) throw Error('ambiguous timeout');
  return Response.json({ url: 'https://social.coop/@caseyg/123' });
 };
 const message = await sendEditorDrafts(app.config, post, publication.revision, ['bluesky', 'mastodon'], { bluesky: 'B', mastodon: 'M' }, { publicFetch, gitFetch: app.gitFetch });
 expect(message).toContain('could not be confirmed'); expect(message).toContain('GitHub update failed');
 const states = await editorDestinations(app.config, post);
 expect(states.find(d => d.service === 'bluesky')?.pending).toBe(true);
 expect(states.find(d => d.service === 'mastodon')?.links).toEqual(['https://social.coop/@caseyg/123']);
 app.failWrites(false);
 await sendEditorDrafts(app.config, post, publication.revision, ['bluesky'], { bluesky: 'do not send' }, { syncOnly: true, publicFetch, gitFetch: app.gitFetch });
 expect(sends).toBe(2); expect(readDocument(app.content()).properties.syndication).toEqual(['https://social.coop/@caseyg/123']);
});

test('manual sends and automatic delivery share claims and preserve the first draft through retry', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['mastodon'], text: 'Original', published: publication.published };
 let calls = 0;
 const first = async () => { calls++; await Promise.resolve(); return Response.json({ url: 'https://social.coop/@caseyg/123' }); };
 await Promise.allSettled([syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, first, () => 1, 'Reviewed draft'), syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, first, () => 1)]);
 expect(calls).toBe(1);
 const key = await syndicationReceiptKey(publication.url, 'mastodon');
 app.rows.clear();
 await expect(syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, async () => { throw Error('timeout'); }, () => 1, 'First draft')).rejects.toThrow();
 let retried = '';
 await syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, async (_url, init) => { retried = new URLSearchParams(String(init?.body)).get('status')!; return Response.json({ url: 'https://social.coop/@caseyg/123' }); }, () => 300002, 'Changed draft');
 expect(retried).toBe('First draft'); expect(JSON.parse(app.rows.get(key)!.value).status).toBe('sent');
});

test('edited Bluesky drafts link the canonical URL wherever it appears using byte offsets', async () => {
 const url = 'https://example.com/2026/11/06/note/'; const text = `🦋 ${url} more text`;
 await syndicate('bluesky', { url, text: 'unused', draft: text, published: post.date, idempotencyKey: 'test' }, { bluesky: { service: 'https://bsky.social', identifier: 'test', password: 'fake' } }, async (target, init) => {
  if (target.endsWith('createSession')) return Response.json({ did: 'did:plc:test', accessJwt: 'fake' });
  const record = JSON.parse(String(init?.body)).record, index = record.facets[0].index;
  expect(record.text).toBe(text);
  expect(new TextDecoder().decode(new TextEncoder().encode(text).slice(index.byteStart, index.byteEnd))).toBe(url);
  return Response.json({});
 });
});

test('a Bluesky send saved under its handle URL is listed once and not written back as a DID URL', async () => {
 // The 2026-11-06 changelog: the send recorded a DID URL, then the post was edited to the handle URL for Bridgy.
 const handleUrl = 'https://bsky.app/profile/caseyagollan.com/post/RKEY';
 const app = setup(`---\ndate: 2026-11-06T12:00:00-05:00\nsyndication:\n  - ${handleUrl}\n---\nOriginal post`);
 const saved = parsePost(app.content(), 'notes', '2026-11-06-note.md');
 const publication = await publicationForPost(saved, app.config.me);
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['bluesky'], text: 'Original', published: publication.published };
 const didUrl = await syndicationOnce(app.bucket, event, 'bluesky', app.config.syndication!, async url => url.endsWith('createSession') ? Response.json({ did: 'did:plc:test', accessJwt: 'fake' }) : Response.json({}), () => 1);
 expect(didUrl).toStartWith('https://bsky.app/profile/did:plc:test/post/');
 // Point the saved link at the same record the receipt names.
 const rkey = didUrl.split('/').at(-1)!;
 const sameRecord = { ...saved, syndication: [handleUrl.replace('RKEY', rkey)] };
 const bluesky = (await editorDestinations(app.config, sameRecord)).find(d => d.service === 'bluesky')!;
 expect(bluesky.links).toEqual([handleUrl.replace('RKEY', rkey)]); expect(bluesky.unrecorded).toBe(false);
 // Without the saved link, the receipt's URL shows once and is marked for syncing.
 const unsaved = (await editorDestinations(app.config, { ...saved, syndication: [] })).find(d => d.service === 'bluesky')!;
 expect(unsaved.links).toEqual([didUrl]); expect(unsaved.unrecorded).toBe(true);
});

test('syncing links does not add a DID URL beside the saved handle URL of the same post', async () => {
 const seed = setup(), first = await publicationForPost(post, seed.config.me);
 const didUrl = await syndicationOnce(seed.bucket, { source: first.url, revision: first.revision, action: 'publish', targets: [], syndicateTo: ['bluesky'], text: 'Original', published: first.published }, 'bluesky', seed.config.syndication!, async url => url.endsWith('createSession') ? Response.json({ did: 'did:plc:test', accessJwt: 'fake' }) : Response.json({}), () => 1);
 const handleUrl = didUrl.replace('did:plc:test', 'caseyagollan.com');
 const app = setup(`---\ndate: 2026-11-06T12:00:00-05:00\nsyndication:\n  - ${handleUrl}\n---\nOriginal post`);
 const saved = parsePost(app.content(), 'notes', '2026-11-06-note.md');
 const message = await sendEditorDrafts({ ...app.config, state: seed.bucket }, saved, (await publicationForPost(saved, app.config.me)).revision, [], {}, { syncOnly: true, gitFetch: app.gitFetch });
 expect(message).toContain('synced'); expect(app.writes()).toBe(0);
 expect(readDocument(app.content()).properties.syndication).toEqual([handleUrl]);
});

test('Bluesky sends link by handle, falling back to the DID', async () => {
 const config = { bluesky: { service: 'https://bsky.social', identifier: 'test', password: 'fake' } };
 const input = { url: 'https://example.com/a/', text: 'Hi', published: post.date, idempotencyKey: 'test' };
 const send = (session: Record<string, string>) => syndicate('bluesky', input, config, async target => target.endsWith('createSession') ? Response.json({ accessJwt: 'fake', ...session }) : Response.json({}));
 expect(await send({ did: 'did:plc:test', handle: 'caseyagollan.com' })).toStartWith('https://bsky.app/profile/caseyagollan.com/post/');
 expect(await send({ did: 'did:plc:test', handle: 'handle.invalid' })).toStartWith('https://bsky.app/profile/did:plc:test/post/');
 expect(await send({ did: 'did:plc:test' })).toStartWith('https://bsky.app/profile/did:plc:test/post/');
});

test('a renamed post reuses the receipt from its old address instead of posting again', async () => {
 const app = setup();
 const old = 'https://example.com/2026/11/06/note/';
 await app.bucket.put(await syndicationReceiptKey(old, 'mastodon'), JSON.stringify({ status: 'sent', startedAt: 0, leaseUntil: 0, url: 'https://social.coop/@casey/1' }));
 const event: DeliveryEvent = { source: 'https://example.com/2026/11/06/better/', revision: 'a'.repeat(64), action: 'publish', targets: [], syndicateTo: ['mastodon'], text: 'Original post', published: post.date, previousSources: [old] };
 let sends = 0;
 const url = await syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, async () => { sends++; return Response.json({ url: 'https://social.coop/@casey/2' }); }, () => 0);
 expect(url).toBe('https://social.coop/@casey/1');
 expect(sends).toBe(0);
 expect(app.rows.has(await syndicationReceiptKey(event.source, 'mastodon'))).toBe(true);
});

test('a thread is sent as one reply chain on each network, and the first post stands for it', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const statuses: URLSearchParams[] = []; const keys: string[] = []; const records: { rkey: string; record: { text: string; reply?: { root: { uri: string; cid: string }; parent: { uri: string; cid: string } } } }[] = [];
 const publicFetch = async (url: string, init?: RequestInit) => {
  if (url.endsWith('/api/v1/statuses')) {
   const body = new URLSearchParams(String(init?.body)); statuses.push(body); keys.push(new Headers(init?.headers).get('Idempotency-Key')!);
   return Response.json({ id: `m${statuses.length}`, url: `https://social.coop/@caseyg/${statuses.length}` });
  }
  if (url.endsWith('createSession')) return Response.json({ did: 'did:plc:test', accessJwt: 'fake', handle: 'caseyagollan.com' });
  const body = JSON.parse(String(init?.body)); records.push(body);
  return Response.json({ uri: `at://did:plc:test/app.bsky.feed.post/${body.rkey}`, cid: `cid${records.length}` });
 };
 const message = await sendEditorDrafts(app.config, post, publication.revision, ['bluesky', 'mastodon'], { bluesky: ['One', 'Two', 'Three'], mastodon: ['Uno', 'Dos'] }, { publicFetch, gitFetch: app.gitFetch });
 expect(message).toContain('Bluesky sent'); expect(message).toContain('Mastodon sent');
 expect(statuses.map(s => [s.get('status'), s.get('in_reply_to_id')])).toEqual([['Uno', null], ['Dos', 'm1']]);
 expect(new Set(keys).size).toBe(2);
 expect(records.map(r => r.record.text)).toEqual(['One', 'Two', 'Three']);
 expect(new Set(records.map(r => r.rkey)).size).toBe(3);
 expect(records[0].record.reply).toBeUndefined();
 const root = { uri: `at://did:plc:test/app.bsky.feed.post/${records[0].rkey}`, cid: 'cid1' };
 expect(records[1].record.reply).toEqual({ root, parent: root });
 expect(records[2].record.reply).toEqual({ root, parent: { uri: `at://did:plc:test/app.bsky.feed.post/${records[1].rkey}`, cid: 'cid2' } });
 // Every post of each thread is saved on the original post, first post first.
 expect(readDocument(app.content()).properties.syndication).toEqual([...records.map(r => `https://bsky.app/profile/caseyagollan.com/post/${r.rkey}`), 'https://social.coop/@caseyg/1', 'https://social.coop/@caseyg/2']);
 // Saved links count as sent: the page lists them all and nothing is left to sync.
 const after = await editorDestinations(app.config, parsePost(app.content(), 'notes', '2026-11-06-note.md'));
 expect(after.map(d => [d.links.length, d.unrecorded])).toEqual([[3, false], [2, false]]);
});

test('a thread that fails partway continues after its last sent post, with the reviewed text', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['mastodon'], text: 'Original', published: publication.published };
 const sent: string[] = []; let fail = true;
 const fetcher = async (_url: string, init?: RequestInit) => {
  const body = new URLSearchParams(String(init?.body));
  if (sent.length === 1 && fail) { fail = false; throw Error('timeout'); }
  sent.push(`${body.get('status')}<${body.get('in_reply_to_id') ?? ''}`);
  return Response.json({ id: `m${sent.length}`, url: `https://social.coop/@caseyg/${sent.length}` });
 };
 await expect(syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, fetcher, () => 1, ['A', 'B', 'C'])).rejects.toThrow();
 const pending = (await editorDestinations(app.config, post)).find(d => d.service === 'mastodon')!;
 expect(pending.pending).toBe(true); expect(pending.thread).toEqual(['A', 'B', 'C']);
 const url = await syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, fetcher, () => 300002, ['changed']);
 expect(url).toBe('https://social.coop/@caseyg/1');
 expect(sent).toEqual(['A<', 'B<m1', 'C<m2']);
});

test('threads are validated post by post before anything is sent', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const dependencies = { publicFetch: async () => { throw Error('must not send'); }, gitFetch: app.gitFetch };
 await expect(sendEditorDrafts(app.config, post, publication.revision, ['bluesky'], { bluesky: ['fine', ''] }, dependencies)).rejects.toMatchObject({ status: 422 });
 await expect(sendEditorDrafts(app.config, post, publication.revision, ['bluesky'], { bluesky: ['fine', 'x'.repeat(301)] }, dependencies)).rejects.toMatchObject({ status: 422 });
 await expect(sendEditorDrafts(app.config, post, publication.revision, ['bluesky'], { bluesky: Array(21).fill('x') }, dependencies)).rejects.toMatchObject({ status: 422 });
 expect(app.rows.size).toBe(0);
});

test('photos in a thread go on the post they name, and past the end on the last post', async () => {
 const photo = (alt: string, post?: number) => ({ bytes: new Uint8Array([1]), type: 'image/jpeg', alt, ...(post ? { post } : {}) });
 const statuses: [string | null, string[]][] = []; const uploads: string[] = [];
 await syndicate('mastodon', { url: 'https://example.com/a/', text: '', published: '2026-11-17T00:00:00Z', idempotencyKey: 'photos', thread: ['One', 'Two', 'Three'], media: [photo('first'), photo('second', 1), photo('late', 7)] }, { mastodon: { instance: 'https://social.coop', token: 'fake' } }, async (url, init) => {
  if (url.endsWith('/api/v2/media')) { uploads.push(String((init?.body as FormData).get('description'))); return Response.json({ id: `p${uploads.length}`, url: 'https://files/x' }); }
  const body = new URLSearchParams(String(init?.body)); statuses.push([body.get('status'), body.getAll('media_ids[]')]);
  return Response.json({ id: `m${statuses.length}`, url: `https://social.coop/@caseyg/${statuses.length}` });
 });
 expect(statuses).toEqual([['One', ['p1']], ['Two', ['p2']], ['Three', ['p3']]]);
 expect(uploads).toEqual(['first', 'second', 'late']);
});

test('a thread stored on the post is what automatic delivery and the page start from', async () => {
 const stored = `---\ndate: 2026-11-06T12:00:00-05:00\nsyndication-thread:\n  - Stored one\n  - Stored two\n---\nOriginal post`;
 const app = setup(stored), saved = parsePost(stored, 'notes', '2026-11-06-note.md');
 const publication = await publicationForPost(saved, app.config.me);
 expect(publication.thread).toEqual(['Stored one', 'Stored two']);
 expect((await editorDestinations(app.config, saved)).map(d => d.thread)).toEqual([['Stored one', 'Stored two'], ['Stored one', 'Stored two']]);
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['mastodon'], text: publication.text, published: publication.published, thread: publication.thread };
 const sent: string[] = [];
 await syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, async (_url, init) => { sent.push(new URLSearchParams(String(init?.body)).get('status')!); return Response.json({ id: `m${sent.length}`, url: `https://social.coop/@caseyg/${sent.length}` }); }, () => 1);
 expect(sent).toEqual(['Stored one', 'Stored two']);
});

test('saving from the page stores the thread on the post without sending, and a one-post thread removes it', async () => {
 const { saveEditorThread } = await import('../src/lib/server/publishing/syndication-editor');
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 expect(await saveEditorThread(app.config, post, publication.revision, { bluesky: ['A', 'B'] }, undefined, app.gitFetch)).toContain('saved');
 expect(readDocument(app.content()).properties['syndication-thread']).toEqual(['A', 'B']);
 expect(app.rows.size).toBe(0);
 const updated = parsePost(app.content(), 'notes', '2026-11-06-note.md');
 // Saving a thread is not a new revision, so it never starts another automatic send.
 expect((await publicationForPost(updated, app.config.me)).revision).toBe(publication.revision);
 await saveEditorThread(app.config, updated, publication.revision, { bluesky: ['Just one'] }, undefined, app.gitFetch);
 expect(readDocument(app.content()).properties['syndication-thread']).toBeUndefined();
 await expect(saveEditorThread(app.config, post, publication.revision, { bluesky: ['ok', ' '] }, undefined, app.gitFetch)).rejects.toMatchObject({ status: 422 });
});

test('a sent thread is kept on the post with its links', async () => {
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const publicFetch = async (url: string) => url.endsWith('createSession') ? Response.json({ did: 'did:plc:test', accessJwt: 'fake' }) : Response.json({ uri: 'at://x', cid: 'c' });
 await sendEditorDrafts(app.config, post, publication.revision, ['bluesky'], { bluesky: ['Sent one', 'Sent two'] }, { publicFetch, gitFetch: app.gitFetch });
 const properties = readDocument(app.content()).properties;
 expect(properties['syndication-thread']).toEqual(['Sent one', 'Sent two']);
 expect(properties.syndication).toHaveLength(2); expect(app.writes()).toBe(1);
});

test('a network’s own stored copy is sent there, a one-post copy as a single post, and the page starts from them', async () => {
 const stored = `---\ndate: 2026-11-06T12:00:00-05:00\nsyndication-thread:\n  - Shared by hand\nsyndication-thread-mastodon:\n  - Mastodon one\n  - Mastodon two\n---\nOriginal post`;
 const app = setup(stored), saved = parsePost(stored, 'notes', '2026-11-06-note.md');
 const publication = await publicationForPost(saved, app.config.me);
 expect(publication.thread).toEqual(['Shared by hand']);
 expect(publication.threads).toEqual({ mastodon: ['Mastodon one', 'Mastodon two'] });
 expect(Object.fromEntries((await editorDestinations(app.config, saved)).map(d => [d.service, d.thread]))).toEqual({ bluesky: ['Shared by hand'], mastodon: ['Mastodon one', 'Mastodon two'] });
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: ['mastodon', 'bluesky'], text: publication.text, published: publication.published, thread: publication.thread, threads: publication.threads };
 const sent: string[] = [];
 await syndicationOnce(app.bucket, event, 'mastodon', app.config.syndication!, async (_url, init) => { sent.push(new URLSearchParams(String(init?.body)).get('status')!); return Response.json({ id: `m${sent.length}`, url: `https://social.coop/@caseyg/${sent.length}` }); }, () => 1);
 expect(sent).toEqual(['Mastodon one', 'Mastodon two']);
 const skeets: string[] = [];
 await syndicationOnce(app.bucket, event, 'bluesky', app.config.syndication!, async (url, init) => { if (url.endsWith('createSession')) return Response.json({ did: 'did:plc:test', accessJwt: 'fake' }); skeets.push(JSON.parse(String(init?.body)).record.text); return Response.json({ uri: 'at://x', cid: 'c' }); }, () => 1);
 expect(skeets).toEqual(['Shared by hand']);
 // Copies are not part of the revision, so writing one never starts another send.
 expect(publication.revision).toBe((await publicationForPost(parsePost(`---\ndate: 2026-11-06T12:00:00-05:00\n---\nOriginal post`, 'notes', '2026-11-06-note.md'), app.config.me)).revision);
});

test('copies that differ are saved per network, with each network’s photo placement, and read back', async () => {
 const { saveEditorThread } = await import('../src/lib/server/publishing/syndication-editor');
 const withPhotos = `---\ndate: 2026-11-06T12:00:00-05:00\nphoto:\n  - https://files.example.com/a.png\n  - https://files.example.com/b.png\n  - https://files.example.com/c.png\n---\nOriginal post`;
 const app = setup(withPhotos), saved = parsePost(withPhotos, 'notes', '2026-11-06-note.md');
 const publication = await publicationForPost(saved, app.config.me);
 const [a, b, c] = publication.photos!.map(photo => photo.url);
 // Bluesky: a thread of three with a photo on each of two posts. Mastodon: one post with one photo.
 const photos = [{ url: a, alt: '', post: 0, on: { bluesky: 0, mastodon: 0 } }, { url: b, alt: '', post: 2, on: { bluesky: 2 } }];
 await saveEditorThread(app.config, saved, publication.revision, { bluesky: ['One @a.bsky.social', 'Two', 'Three'], mastodon: ['One @a@social.example, all in one post'] }, photos, app.gitFetch);
 const properties = readDocument(app.content()).properties;
 expect(properties['syndication-thread']).toBeUndefined();
 expect(properties['syndication-thread-bluesky']).toEqual(['One @a.bsky.social', 'Two', 'Three']);
 expect(properties['syndication-thread-mastodon']).toEqual(['One @a@social.example, all in one post']);
 expect(properties['syndication-photo-post']).toEqual([0, 2, 0]);
 expect(properties['syndication-photo-post-bluesky']).toEqual([0, 2, -1]);
 expect(properties['syndication-photo-post-mastodon']).toEqual([0, -1, -1]);
 const again = await publicationForPost(parsePost(app.content(), 'notes', '2026-11-06-note.md'), app.config.me);
 expect(again.revision).toBe(publication.revision);
 expect(again.threads).toEqual({ bluesky: ['One @a.bsky.social', 'Two', 'Three'], mastodon: ['One @a@social.example, all in one post'] });
 expect(again.photos!.map(photo => photo.on)).toEqual([{ bluesky: 0, mastodon: 0 }, { bluesky: 2 }, {}]);
 // The same text and placement everywhere goes back to the shared properties alone.
 const same = [a, b, c].map(url => ({ url, alt: '', post: 0, on: { bluesky: 0, mastodon: 0 } }));
 await saveEditorThread(app.config, saved, publication.revision, { bluesky: ['One', 'Two'], mastodon: ['One', 'Two'] }, same, app.gitFetch);
 const shared = readDocument(app.content()).properties;
 expect(shared['syndication-thread']).toEqual(['One', 'Two']);
 for (const key of ['syndication-thread-bluesky', 'syndication-thread-mastodon', 'syndication-photo-post', 'syndication-photo-post-bluesky', 'syndication-photo-post-mastodon']) expect(shared[key]).toBeUndefined();
});

test('each network is sent its own photos, each on its own post', async () => {
 const withPhotos = `---\ndate: 2026-11-06T12:00:00-05:00\nphoto:\n  - https://files.example.com/a.png\n  - https://files.example.com/b.png\nsyndication-photo-post-bluesky:\n  - 1\n  - 0\nsyndication-photo-post-mastodon:\n  - 0\n  - -1\n---\nOriginal post`;
 const app = setup(withPhotos), saved = parsePost(withPhotos, 'notes', '2026-11-06-note.md');
 const publication = await publicationForPost(saved, app.config.me);
 expect(publication.photos!.map(photo => photo.on)).toEqual([{ bluesky: 1, mastodon: 0 }, { bluesky: 0 }]);
 const { photosFor } = await import('../src/lib/thread-photos');
 expect(photosFor(publication.photos!, 'bluesky').map(photo => [photo.url.slice(-5), photo.post ?? 0])).toEqual([['a.png', 1], ['b.png', 0]]);
 expect(photosFor(publication.photos!, 'mastodon').map(photo => [photo.url.slice(-5), photo.post ?? 0])).toEqual([['a.png', 0]]);
 const { chosenPhotos } = await import('../src/lib/server/publishing/syndication-editor');
 const url = publication.photos![0].url;
 for (const on of [{ twitter: 0 }, { bluesky: -1 }, { bluesky: 20 }, { mastodon: 1.5 }, [0], 'bluesky']) expect(() => chosenPhotos(publication.photos!, [{ url, alt: '', on }])).toThrow();
 expect(chosenPhotos(publication.photos!, [{ url, alt: '', on: { mastodon: 3 } }])).toEqual([{ url, alt: '', on: { mastodon: 3 } }]);
});

test('pictures in the text are offered, and the ones placed are kept with the copies', async () => {
 const { saveEditorThread, postPhotos } = await import('../src/lib/server/publishing/syndication-editor');
 const article = `---\ndate: 2026-11-06T12:00:00-05:00\nphoto:\n  - https://files.example.com/a.png\nfeatured: https://files.example.com/lead.png\n---\nIntro\n\n![The stairwell](https://files.example.com/in-text.png)\n\n<img src="/media/relative.jpg" alt="Relative">\n\n![Again](https://files.example.com/a.png)`;
 const app = setup(article), saved = parsePost(article, 'notes', '2026-11-06-note.md');
 const offered = await postPhotos(app.config, saved);
 expect(offered.map(photo => [photo.url.replace(/^https:\/\/[^/]+/, ''), photo.alt, photo.on])).toEqual([
  ['/a.png', '', undefined], ['/lead.png', '', {}], ['/in-text.png', 'The stairwell', {}], ['/media/relative.jpg', 'Relative', {}]]);
 const publication = await publicationForPost(saved, app.config.me);
 const text = offered[2].url;
 // The picture from the text goes on Bluesky's second post only, with new alt text; the attached photo stays where it was.
 await saveEditorThread(app.config, saved, publication.revision, { bluesky: ['One', 'Two'], mastodon: ['One'] }, [{ url: offered[0].url, alt: '', on: { bluesky: 0, mastodon: 0 } }, { url: text, alt: 'Stairwell, from below', on: { bluesky: 1 } }], app.gitFetch);
 const properties = readDocument(app.content()).properties;
 expect(properties['syndication-photo']).toEqual([{ value: text, alt: 'Stairwell, from below' }]);
 expect(properties['syndication-photo-post-bluesky']).toEqual([0, 1]);
 expect(properties['syndication-photo-post-mastodon']).toEqual([0, -1]);
 expect(properties.photo).toEqual(['https://files.example.com/a.png']);
 const again = await publicationForPost(parsePost(app.content(), 'notes', '2026-11-06-note.md'), app.config.me);
 expect(again.revision).toBe(publication.revision);
 const { photosFor } = await import('../src/lib/thread-photos');
 expect(photosFor(again.photos!, 'bluesky').map(photo => [photo.url, photo.alt, photo.post ?? 0])).toEqual([[offered[0].url, '', 0], [text, 'Stairwell, from below', 1]]);
 expect(photosFor(again.photos!, 'mastodon').map(photo => photo.url)).toEqual([offered[0].url]);
 // Pictures still only offered are never sent.
 expect(again.photos!.filter(photo => photo.on && !Object.keys(photo.on).length).map(photo => photo.url.slice(-8))).toEqual(['lead.png', 'tive.jpg']);
 // Taking it off again removes the property.
 await saveEditorThread(app.config, saved, publication.revision, { bluesky: ['One', 'Two'], mastodon: ['One', 'Two'] }, [{ url: offered[0].url, alt: '', on: { bluesky: 0, mastodon: 0 } }], app.gitFetch);
 const cleared = readDocument(app.content()).properties;
 for (const key of ['syndication-photo', 'syndication-photo-post', 'syndication-photo-post-bluesky', 'syndication-photo-post-mastodon']) expect(cleared[key]).toBeUndefined();
});

test('posts added to a sent thread reply to its last post, are dated when added, and join the post’s links', async () => {
 const { extendEditorThreads } = await import('../src/lib/server/publishing/syndication-extend');
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const statuses: string[] = [], records: { text: string; createdAt: string; reply?: { root: { uri: string; cid: string }; parent: { uri: string; cid: string } } }[] = [];
 const publicFetch = async (url: string, init?: RequestInit) => {
  if (url.endsWith('createSession')) return Response.json({ did: 'did:plc:test', accessJwt: 'fake', handle: 'test' });
  if (url.includes('getRecord')) return Response.json({ uri: `at://did:plc:test/app.bsky.feed.post/${new URL(url).searchParams.get('rkey')}`, cid: 'found-cid' });
  if (url.includes('putRecord')) { const body = JSON.parse(String(init?.body)); records.push(body.record); return Response.json({ uri: `at://did:plc:test/app.bsky.feed.post/${body.rkey}`, cid: `cid${records.length}` }); }
  const body = new URLSearchParams(String(init?.body));
  statuses.push(`${body.get('status')}<${body.get('in_reply_to_id') ?? ''}`);
  return Response.json({ id: `${100 + statuses.length}`, url: `https://social.coop/@caseyg/${100 + statuses.length}` });
 };
 // A single post goes out first, as automatic sending or the page would send it.
 await sendEditorDrafts(app.config, post, publication.revision, ['bluesky', 'mastodon'], { bluesky: ['First'], mastodon: ['First'] }, { publicFetch, gitFetch: app.gitFetch });
 expect(statuses).toEqual(['First<']);
 const first = parsePost(app.content(), 'notes', '2026-11-06-note.md');
 const later = Date.parse('2026-12-03T12:00:00Z');
 const message = await extendEditorThreads(app.config, first, publication.revision, { bluesky: ['More', 'And more'], mastodon: ['More'] }, { publicFetch, gitFetch: app.gitFetch, now: () => later });
 expect(message).toBe('Added to the Bluesky thread. Added to the Mastodon thread.');
 expect(statuses).toEqual(['First<', 'More<101']);
 expect(records.map(record => record.text)).toEqual(['First', 'More', 'And more']);
 expect(records[1].reply!.root).toEqual({ uri: records[1].reply!.parent.uri, cid: 'found-cid' });
 expect(records[2].reply!.parent.cid).toBe('cid2');
 expect(records[2].reply!.root.cid).toBe('found-cid');
 expect(records[1].createdAt.startsWith('2026-12-03T12:00:00')).toBe(true);
 const links = readDocument(app.content()).properties.syndication as string[];
 expect(links.filter(link => link.startsWith('https://bsky.app/')).length).toBe(3);
 expect(links.filter(link => link.startsWith('https://social.coop/'))).toEqual(['https://social.coop/@caseyg/101', 'https://social.coop/@caseyg/102']);
 // A second addition replies to the newest post.
 const second = parsePost(app.content(), 'notes', '2026-11-06-note.md');
 await extendEditorThreads(app.config, second, publication.revision, { mastodon: ['Third'] }, { publicFetch, gitFetch: app.gitFetch, now: () => later + 60000 });
 expect(statuses.at(-1)).toBe('Third<102');
 // Nothing to add to, nothing sent.
 await expect(extendEditorThreads(app.config, post, publication.revision, {}, { publicFetch, gitFetch: app.gitFetch })).rejects.toMatchObject({ status: 422 });
});

test('a post sent before the site kept ids is found again from its link, and an addition that stops partway carries on', async () => {
 const { extendEditorThreads } = await import('../src/lib/server/publishing/syndication-extend');
 const old = `---\ndate: 2026-11-06T12:00:00-05:00\nsyndication:\n  - https://social.coop/@caseyg/55\n---\nOriginal post`;
 const app = setup(old), saved = parsePost(old, 'notes', '2026-11-06-note.md'), publication = await publicationForPost(saved, app.config.me);
 const statuses: string[] = []; let fail = true;
 const publicFetch = async (_url: string, init?: RequestInit) => {
  const body = new URLSearchParams(String(init?.body));
  if (statuses.length === 1 && fail) { fail = false; throw Error('timeout'); }
  statuses.push(`${body.get('status')}<${body.get('in_reply_to_id') ?? ''}`);
  return Response.json({ id: `${60 + statuses.length}`, url: `https://social.coop/@caseyg/${60 + statuses.length}` });
 };
 expect(await extendEditorThreads(app.config, saved, publication.revision, { mastodon: ['Two', 'Three'] }, { publicFetch, gitFetch: app.gitFetch, now: () => 1000 })).toContain('could not be confirmed');
 expect(statuses).toEqual(['Two<55']);
 const waiting = (await editorDestinations(app.config, saved)).find(d => d.service === 'mastodon')!;
 expect(waiting.pending).toBe(true); expect(waiting.continuing).toEqual(['Three']);
 expect(await extendEditorThreads(app.config, saved, publication.revision, { mastodon: ['ignored'] }, { publicFetch, gitFetch: app.gitFetch, now: () => 400000 })).toBe('Added to the Mastodon thread.');
 expect(statuses).toEqual(['Two<55', 'Three<61']);
 expect((readDocument(app.content()).properties.syndication as string[])).toEqual(['https://social.coop/@caseyg/55', 'https://social.coop/@caseyg/61', 'https://social.coop/@caseyg/62']);
});

test('Mastodon’s content warning can be written on each post, kept on the post, sent, and taken off', async () => {
 const { saveEditorThread } = await import('../src/lib/server/publishing/syndication-editor');
 const ai = '---\ndate: 2026-11-06T12:00:00-05:00\n---\nMine, all of these words. <ai by="Claude Fable 5.2">Not mine.</ai>';
 const app = setup(ai), original = parsePost(ai, 'notes', '2026-11-06-note.md');
 const publication = await publicationForPost(original, app.config.me);
 // The page starts from the site's own warning, in the AI label's words, on every post.
 const mastodon = (await editorDestinations(app.config, original)).find(d => d.service === 'mastodon')!;
 expect(mastodon.warning).toBe('Some AI');
 expect(mastodon.warnings).toEqual(['Some AI']);
 expect(mastodon.draft).not.toContain('Some AI');
 expect((await editorDestinations(app.config, original)).find(d => d.service === 'bluesky')!.warnings).toBeUndefined();
 // Left as it was on every post, nothing is stored.
 await saveEditorThread(app.config, original, publication.revision, { mastodon: ['A', 'B'] }, undefined, app.gitFetch, ['Some AI', 'Some AI']);
 expect(readDocument(app.content()).properties['syndication-content-warning-mastodon']).toBeUndefined();
 // One per post when they differ; the same on every post is kept once.
 await saveEditorThread(app.config, original, publication.revision, { mastodon: ['A', 'B', 'C'] }, undefined, app.gitFetch, ['  Spoilers:\n the ending ', '', '']);
 expect(readDocument(app.content()).properties['syndication-content-warning-mastodon']).toEqual(['Spoilers: the ending', '']);
 const saved = parsePost(app.content(), 'notes', '2026-11-06-note.md');
 const kept = await publicationForPost(saved, app.config.me);
 expect(kept.revision).toBe(publication.revision);
 expect(kept.warnings).toEqual({ mastodon: ['Spoilers: the ending', ''] });
 // Each post of the thread shows its own, a post past the end taking the last.
 expect((await editorDestinations(app.config, parsePost(app.content().replace('---\nMine', 'syndication-thread-mastodon:\n  - A\n  - B\n  - C\n---\nMine'), 'notes', '2026-11-06-note.md'))).find(d => d.service === 'mastodon')!.warnings).toEqual(['Spoilers: the ending', '', '']);
 await saveEditorThread(app.config, saved, publication.revision, { mastodon: ['A', 'B'] }, undefined, app.gitFetch, ['CW', 'CW']);
 expect(readDocument(app.content()).properties['syndication-content-warning-mastodon']).toEqual(['CW']);
 // Sent as written, post by post.
 const bodies: URLSearchParams[] = [];
 const publicFetch = async (_url: string, init?: RequestInit) => { bodies.push(new URLSearchParams(String(init?.body))); return Response.json({ id: `m${bodies.length}`, url: `https://social.coop/@caseyg/${bodies.length}` }); };
 const fresh = setup(ai);
 await sendEditorDrafts(fresh.config, original, publication.revision, ['mastodon'], { mastodon: ['One', 'Two', 'Three'] }, { publicFetch, gitFetch: fresh.gitFetch, warning: ['Spoilers', '', 'Some AI'] });
 expect(bodies.map(body => body.get('spoiler_text'))).toEqual(['Spoilers', null, 'Some AI']);
 expect(readDocument(fresh.content()).properties['syndication-content-warning-mastodon']).toEqual(['Spoilers', '', 'Some AI']);
 // A warning counts toward its own post's 500 characters.
 const long = setup(ai);
 await expect(sendEditorDrafts(long.config, original, publication.revision, ['mastodon'], { mastodon: ['ok', 'x'.repeat(490)] }, { publicFetch: async () => Response.json({}), gitFetch: long.gitFetch, warning: ['', 'Twenty characters ok'] })).rejects.toMatchObject({ status: 422 });
 const fits = setup(ai);
 await sendEditorDrafts(fits.config, original, publication.revision, ['mastodon'], { mastodon: ['x'.repeat(490), 'ok'] }, { publicFetch, gitFetch: fits.gitFetch, warning: ['', 'Twenty characters ok'] });
});

test('automatic delivery sends the post’s own Mastodon warnings, and Bluesky keeps the site’s', async () => {
 const { warningsFor } = await import('../src/lib/server/publishing/delivery');
 const event = { warning: 'Some AI', warnings: { mastodon: ['Spoilers', ''] } };
 expect(warningsFor(event, 'mastodon')).toEqual(['Spoilers', '']);
 expect(warningsFor(event, 'bluesky')).toBeUndefined();
 expect(warningsFor({}, 'mastodon')).toBeUndefined();
 // A post past the end takes the last warning; an empty one sends none.
 const sent: URLSearchParams[] = [];
 await syndicate('mastodon', { url: 'https://example.com/a/', text: 'x', published: '2026-11-06', idempotencyKey: 'k', thread: ['1', '2', '3'], warning: 'Some AI', postWarnings: ['', 'Spoilers'] }, { mastodon: { instance: 'https://social.coop', token: 't' } }, async (_url, init) => { sent.push(new URLSearchParams(String(init?.body))); return Response.json({ id: String(sent.length), url: `https://social.coop/@caseyg/${sent.length}` }); });
 expect(sent.map(body => body.get('spoiler_text'))).toEqual([null, 'Spoilers', 'Spoilers']);
});

test('a picture uploaded for the copies alone is placed, kept with them, and offered again', async () => {
 const { saveEditorThread, ownMedia } = await import('../src/lib/server/publishing/syndication-editor');
 const app = setup(), publication = await publicationForPost(post, app.config.me);
 const config = { ...app.config, mediaBaseUrl: 'https://files.example.com/publishing/' };
 const shot = 'https://files.example.com/publishing/2026/12/shot.png';
 expect(ownMedia(config)(shot)).toBe(true);
 for (const other of ['https://elsewhere.example/shot.png', 'https://files.example.com/other/shot.png', 'http://files.example.com/publishing/shot.png', `${shot}?x=1`]) expect(ownMedia(config)(other)).toBe(false);
 await saveEditorThread(config, post, publication.revision, { bluesky: ['A', 'B'], mastodon: ['A', 'B'] }, [{ url: shot, alt: 'The settings screen', on: { bluesky: 1, mastodon: 1 } }], app.gitFetch);
 const properties = readDocument(app.content()).properties;
 expect(properties['syndication-photo']).toEqual([{ value: shot, alt: 'The settings screen' }]);
 expect(properties['syndication-photo-post']).toEqual([1]);
 expect(properties.photo).toBeUndefined();
 const saved = await publicationForPost(parsePost(app.content(), 'notes', '2026-11-06-note.md'), app.config.me);
 expect(saved.photos).toEqual([{ url: shot, alt: 'The settings screen', post: 1 }]);
 // A picture from anywhere else is refused.
 await expect(saveEditorThread(config, post, publication.revision, { bluesky: ['A'] }, [{ url: 'https://elsewhere.example/shot.png', alt: '', on: { bluesky: 0 } }], app.gitFetch)).rejects.toMatchObject({ status: 422 });
});
