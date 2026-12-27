import { describe, expect, test } from 'bun:test';
import { enqueueDelivery, listQueue, processOutbox, retryJob, setAsideJob, type DeliveryEvent, type OutboxJob } from '../src/lib/server/publishing/outbox';
import { clearDeliveryQueue, deliveryBacklog, deliveryOn, processPublishing, reconcilePublications, setDeliveryOn, skipDeliveryBacklog } from '../src/lib/server/publishing/delivery';
import { queued } from '../src/lib/server/publishing/delivery-view';
import { backlogLine, deliveryDetail, type QueuedDelivery } from '../src/lib/delivery-queue';
import type { PublishingConfig } from '../src/lib/server/publishing/micropub';
import type { Publication } from '../src/lib/server/publishing/publication';

const event: DeliveryEvent = { source: 'https://example.com/2026/11/29/note/', revision: 'a'.repeat(64), action: 'publish', targets: ['https://other.test/post'], syndicateTo: ['mastodon', 'bluesky'], text: 'Which cinnamon is festive?', published: '2026-11-29T13:39:13-05:00' };
function setup() {
	const files = new Map<string, { etag: string; data: string }>(); let version = 0;
	const bucket = {
		async delete(key: string) { files.delete(key); },
		async get(key: string) { const value = files.get(key); return value ? { etag: value.etag, json: async () => JSON.parse(value.data), text: async () => value.data } : null; },
		async put(key: string, data: string, options?: { onlyIf?: { etagMatches?: string; etagDoesNotMatch?: string } }) {
			const current = files.get(key); const condition = options?.onlyIf;
			if (condition?.etagMatches && current?.etag !== condition.etagMatches) return null;
			if (condition?.etagDoesNotMatch === '*' && current) return null;
			const value = { etag: String(++version), data }; files.set(key, value); return { etag: value.etag };
		},
		async list(options: { prefix: string; limit: number; cursor?: string }) {
			const keys = [...files.keys()].filter(key => key.startsWith(options.prefix)).sort();
			return { objects: keys.slice(0, options.limit).map(key => ({ key })), truncated: false };
		}
	} as unknown as R2Bucket;
	return { bucket, files, read: (id: string) => JSON.parse(files.get(`private/outbox/${id}.json`)!.data) as OutboxJob };
}
const config = (bucket: R2Bucket): PublishingConfig => ({ me: 'https://example.com/', introspectionEndpoint: 'https://auth.example/introspect', owner: 'caseyg', repo: 'content', branch: 'test', token: 'git', timeZone: 'America/New_York', state: bucket });
const publication = (slug: string, revision: string, extra: Partial<Publication> = {}): Publication => ({ url: `https://example.com/2026/11/29/${slug}/`, revision: revision.repeat(64), targets: ['https://other.test/post'], syndicateTo: [], text: slug, published: '2026-11-29T12:00:00-05:00', ...extra } as Publication);
const manifest = (publications: Publication[]) => async () => Response.json({ version: 1, publications });

describe('the sending switch', () => {
	test('starts off, and nothing is fetched or sent while it is off', async () => {
		const { bucket, read } = setup();
		const id = await enqueueDelivery(bucket, event, 0);
		expect(await deliveryOn(bucket)).toBe(false);
		expect(await processPublishing(config(bucket), { publicFetch: async () => { throw new Error('must not fetch'); } })).toEqual({ processed: 0, failed: 0 });
		expect(read(id).attempts).toBe(0);
	});
	test('turned on, the next run takes the queue', async () => {
		const { bucket, read } = setup();
		const id = await enqueueDelivery(bucket, event, 0);
		await setDeliveryOn(bucket, true);
		expect(await deliveryOn(bucket)).toBe(true);
		// The post's page is not public here, so the job is tried and kept for later.
		await processPublishing(config(bucket), { publicFetch: async () => new Response('', { status: 404 }), gitFetch: (async () => new Response('', { status: 404 })) as unknown as typeof fetch, now: () => 1000 });
		expect(read(id).attempts).toBe(1);
		await setDeliveryOn(bucket, false);
		expect(await deliveryOn(bucket)).toBe(false);
	});
});

describe('the queue', () => {
	test('lists waiting and failed jobs, newest first, and not finished ones', async () => {
		const { bucket } = setup();
		const waiting = await enqueueDelivery(bucket, event, 10);
		const failing = await enqueueDelivery(bucket, { ...event, source: 'https://example.com/2026/11/28/older/' }, 5);
		const done = await enqueueDelivery(bucket, { ...event, source: 'https://example.com/2026/11/27/done/' }, 1);
		await processOutbox(bucket, async job => { if (job.id === done) return 'done'; if (job.id === failing) throw Object.assign(new Error('no'), { retryable: false }); throw new Error('later'); }, { now: () => 100 });
		const queue = await listQueue(bucket);
		expect(queue.map(job => [job.id, job.status])).toEqual([[waiting, 'pending'], [failing, 'failed']]);
	});
	test('a removed job is never sent, and removing it again finds nothing', async () => {
		const { bucket, read } = setup();
		const id = await enqueueDelivery(bucket, event, 0);
		expect(await setAsideJob(bucket, id, 10)).toBe('changed');
		expect(read(id).status).toBe('superseded');
		let calls = 0;
		await processOutbox(bucket, async () => { calls++; return 'done'; }, { now: () => 20 });
		expect(calls).toBe(0);
		expect(await listQueue(bucket)).toEqual([]);
		expect(await setAsideJob(bucket, id, 30)).toBe('missing');
		expect(await setAsideJob(bucket, 'not-an-id', 30)).toBe('missing');
	});
	test('trying a failed job again puts it back with its attempts cleared and its progress kept', async () => {
		const { bucket, read } = setup();
		const id = await enqueueDelivery(bucket, event, 0);
		await processOutbox(bucket, async (job, checkpoint) => { await checkpoint({ ...job.progress, webmentions: event.targets }); throw Object.assign(new Error('no'), { retryable: false }); }, { now: () => 100 });
		expect(read(id).status).toBe('failed');
		expect(await retryJob(bucket, id, 200)).toBe('changed');
		const job = read(id);
		expect([job.status, job.attempts, job.nextAttemptAt, job.error]).toEqual(['pending', 0, 200, undefined]);
		expect(job.progress.webmentions).toEqual(event.targets);
		let calls = 0;
		await processOutbox(bucket, async () => { calls++; return 'done'; }, { now: () => 300 });
		expect(calls).toBe(1);
		expect(await listQueue(bucket)).toEqual([]);
	});
	test('a job being sent right now is left alone', async () => {
		const { bucket, read } = setup();
		const id = await enqueueDelivery(bucket, event, 0);
		let during: string | undefined;
		await processOutbox(bucket, async () => { during = await setAsideJob(bucket, id, 150); return 'done'; }, { now: () => 100 });
		expect(during).toBe('sending');
		expect(read(id).status).toBe('done');
	});
	test('clearing empties it', async () => {
		const { bucket } = setup();
		await enqueueDelivery(bucket, event, 0);
		await enqueueDelivery(bucket, { ...event, source: 'https://example.com/2026/11/28/older/' }, 0);
		expect(await clearDeliveryQueue(bucket, 10)).toBe(2);
		expect(await listQueue(bucket)).toEqual([]);
	});
	test('shows what is left to send and never the targets themselves', async () => {
		const { bucket, read } = setup();
		const id = await enqueueDelivery(bucket, event, 0);
		await processOutbox(bucket, async (job, checkpoint) => { await checkpoint({ ...job.progress, syndication: { mastodon: 'https://social.example/@c/1' } }); throw new Error('later'); }, { now: () => 100 });
		const view = queued(read(id));
		expect(view).toMatchObject({ title: 'Which cinnamon is festive?', networks: ['mastodon', 'bluesky'], sent: ['mastodon'], links: 1, linksSent: 0, status: 'waiting', attempts: 1 });
		expect(JSON.stringify(view)).not.toContain('other.test');
	});
});

describe('the backlog', () => {
	test('counts posts changed while sending was off, and skipping it leaves only later changes', async () => {
		const { bucket, files } = setup();
		const first = publication('first', 'a');
		await reconcilePublications(bucket, [first], 0);
		const changed = [publication('first', 'b'), publication('second', 'c', { targets: ['https://a.test/', 'https://b.test/'], syndicateTo: ['bluesky'] }), publication('quiet', 'd', { targets: [] })];
		expect(await deliveryBacklog(config(bucket), manifest(changed))).toEqual({ posts: 2, links: 3, copies: 1 });
		// Counting queues nothing.
		expect([...files.keys()].filter(key => key.startsWith('private/outbox/'))).toHaveLength(0);
		await skipDeliveryBacklog(config(bucket), manifest(changed));
		expect(await deliveryBacklog(config(bucket), manifest(changed))).toEqual({ posts: 0, links: 0, copies: 0 });
		await reconcilePublications(bucket, [...changed, publication('third', 'e')], 1);
		expect([...files.keys()].filter(key => key.startsWith('private/outbox/'))).toHaveLength(1);
	});
	test('a post last seen with its measured sizes in its revision has not changed', async () => {
		const { bucket, files } = setup();
		await reconcilePublications(bucket, [publication('sized', 'a'), publication('edited', 'b')], 0);
		await reconcilePublications(bucket, [publication('sized', 'c', { sizedRevision: 'a'.repeat(64) }), publication('edited', 'd', { sizedRevision: 'e'.repeat(64) })], 1);
		expect([...files.keys()].filter(key => key.startsWith('private/outbox/'))).toHaveLength(1);
	});
	test('a manifest that cannot be read is an error, not an empty backlog', async () => {
		const { bucket } = setup();
		await expect(deliveryBacklog(config(bucket), async () => new Response('', { status: 500 }))).rejects.toThrow();
		await expect(skipDeliveryBacklog(config(bucket), async () => Response.json({ version: 2, publications: [] }))).rejects.toThrow();
	});
});

describe('the lines /account shows', () => {
	const item: QueuedDelivery = { id: 'x', url: 'https://example.com/a/', title: 'A note', action: 'publish', networks: ['mastodon', 'bluesky'], sent: [], links: 2, linksSent: 0, status: 'waiting', attempts: 0, nextAttemptAt: 0, createdAt: 0 };
	const at = () => '3:05 PM';
	test('say what is left and how it is going', () => {
		expect(deliveryDetail(item, at)).toBe('Mastodon, Bluesky, 2 Webmentions · Waiting');
		expect(deliveryDetail({ ...item, sent: ['mastodon'], linksSent: 1, attempts: 3 }, at)).toBe('Bluesky, 1 Webmention · Tried 3 times, next at 3:05 PM');
		expect(deliveryDetail({ ...item, status: 'sending' }, at)).toBe('Mastodon, Bluesky, 2 Webmentions · Sending');
		expect(deliveryDetail({ ...item, networks: [], links: 1, status: 'failed', attempts: 20 }, at)).toBe('1 Webmention · Couldn’t be sent after 20 tries');
		expect(deliveryDetail({ ...item, action: 'remove', networks: [], links: 1 }, at)).toBe('Removal, 1 Webmention · Waiting');
	});
	test('say what turning on would send', () => {
		expect(backlogLine({ posts: 148, links: 371, copies: 2 })).toBe('148 posts changed while sending was off, with 371 Webmentions and 2 social copies to send.');
		expect(backlogLine({ posts: 1, links: 1, copies: 0 })).toBe('1 post changed while sending was off, with 1 Webmention to send.');
	});
});
