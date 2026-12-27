import { fromHtml } from 'hast-util-from-html';
import type { Nodes } from 'hast';
import type { PublishingConfig } from './micropub';
import { parsePost, isPublicPost } from '../parse-post';
import { isArchiveImport, publicationForPost, publicationRevision, type Publication } from './publication';
import { enqueueDelivery, listQueue, processOutbox, setAsideJob, type DeliveryEvent, type OutboxJob, type DeliveryProgress } from './outbox';
import { createGitHubStore } from './github';
import { updateDocument, readDocument } from './document';
import { DeliveryError, publicUrl, safePublicFetch, safePublicManifestFetch, type PublicFetcher } from './public-fetch';
import { sendWebmention } from './webmention';
import { syndicate, syndicationKey, type SentPart, type SyndicationConfig } from './syndication';
import { PHOTO_LIMITS } from '../../social-text';
import { preparePhotos, type PhotoSources, type PreparedPhoto, type SyndicationPhoto } from './syndication-photos';
import { altText, editorPhotos, photosWithAlts } from './photo-properties';
import { COPY_PHOTO_PROPERTY, NETWORK_PHOTO_POST_PROPERTIES, storedCopyPhotos, storedPhotoPosts, storedThread, storedWarnings, threadUpdate, type ThreadEdits } from './syndication-thread';
import { photosFor } from '../../thread-photos';
import { readTemplates } from './syndication-templates';
import { standardSiteCard, syncAtprotoRecords, type LinkCard } from './atproto-records';

type Service = 'mastodon' | 'bluesky';
const services = ['mastodon', 'bluesky'] as const;
export function syndicationTargets(config: PublishingConfig): { uid: string; name: string }[] {
 return services.filter(service => config.syndication?.[service] && config.state).map(service => ({ uid: new URL(`/syndication/${service}`, config.me).href, name: service === 'mastodon' ? 'Mastodon' : 'Bluesky' }));
}
export function requestedSyndication(value: unknown, config: PublishingConfig): Service[] {
 if (value === undefined) return [];
 if (!Array.isArray(value) || value.some(uid => typeof uid !== 'string')) throw new Error('Use an array of syndication target URLs');
 const advertised = syndicationTargets(config);
 return [...new Set(value.map(uid => {
  const target = advertised.find(item => item.uid === uid);
  if (!target) throw new Error('Syndication target is not configured');
  return uid.endsWith('/mastodon') ? 'mastodon' as const : 'bluesky' as const;
 }))];
}
const splitPath = (path: string) => { const index = path.indexOf('/'); return [path.slice(0, index), path.slice(index + 1)] as const; };
const visible = (post: ReturnType<typeof parsePost>) => !post.draft && isPublicPost(post);
const hash = async (text: string) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))), byte => byte.toString(16).padStart(2,'0')).join('');
function eventFor(publication: Publication, previous?: Publication, action: 'publish' | 'remove' = 'publish', generation?: string): DeliveryEvent {
 return { source: publication.url, revision: publication.revision, generation, action, targets: [...new Set([...publication.targets, ...(previous?.targets ?? [])])], syndicateTo: action === 'publish' ? publication.syndicateTo.filter((service): service is Service => services.includes(service as Service)) : [], text: publication.text, title: publication.title, published: publication.published, sourcePath: publication.sourcePath, ...(publication.previousUrls?.length ? { previousSources: publication.previousUrls } : {}), ...(action === 'publish' && publication.photos?.length ? { photos: publication.photos } : {}), ...(action === 'publish' && publication.thread ? { thread: publication.thread } : {}), ...(action === 'publish' && publication.threads ? { threads: publication.threads } : {}), ...(action === 'publish' && publication.warning ? { warning: publication.warning } : {}), ...(action === 'publish' && publication.warnings ? { warnings: publication.warnings } : {}), ...(action === 'publish' && publication.document ? { document: publication.document } : {}) };
}

/** The request path and manifest recovery share a durable transition before enqueue.
 * Saving the full event first also recovers a crash between intent and job creation. */
async function queueTransition(bucket: R2Bucket, event: DeliveryEvent, now = Date.now()): Promise<void> {
 const key = `private/transitions/${await hash(event.source)}.json`;
 for (let attempt = 0; attempt < 4; attempt++) {
  const stored = await bucket.get(key);
  const previous = stored ? await stored.json<DeliveryEvent>() : undefined;
  const recovering = event.generation?.startsWith('scan:');
  const same = previous?.action === event.action && (event.action === 'remove' || (previous.revision === event.revision && JSON.stringify(previous.syndicateTo) === JSON.stringify(event.syndicateTo)));
  if (previous && same && (recovering || previous.generation === event.generation)) {
   await enqueueDelivery(bucket, previous, now); return;
  }
  const written = await bucket.put(key, JSON.stringify(event), { onlyIf: stored ? { etagMatches: stored.etag } : { etagDoesNotMatch: '*' } });
  if (!written) continue;
  await enqueueDelivery(bucket, event, now); return;
 }
 throw new DeliveryError('Publication transition raced', true);
}

/** Git is authoritative; a failed immediate enqueue is recovered from the next public manifest. */
export async function queuePublication(config: PublishingConfig, path: string, markdown: string, previous?: string, generation?: string, previousPath = path): Promise<boolean> {
 if (!config.state) return true;
 const [folder,file] = splitPath(path);
 const post = parsePost(markdown, folder, file);
 const old = previous === undefined ? undefined : parsePost(previous, ...splitPath(previousPath));
 if (!visible(post) && (!old || !visible(old))) return true;
 const current = await publicationForPost(post, config.me);
 const before = old ? await publicationForPost(old, config.me) : undefined;
 const event = eventFor(current, before, visible(post) ? 'publish' : 'remove', generation);
 if (!event.targets.length && !event.syndicateTo.length) return true;
 try { await queueTransition(config.state, event); return true; }
 catch { console.warn(JSON.stringify({ event: 'publishing_delivery_deferred' })); return false; }
}

const MANIFEST_KEY = 'private/publication-manifest.json';
type Snapshot = { publications: Publication[]; generation: number; etag?: string; stored: boolean };
async function readSnapshot(bucket: R2Bucket): Promise<Snapshot> {
 const stored = await bucket.get(MANIFEST_KEY);
 const snapshot = stored ? await stored.json<Publication[] | { publications: Publication[]; generation: number }>() : undefined;
 return { publications: snapshot ? (Array.isArray(snapshot) ? snapshot : snapshot.publications) : [], generation: snapshot && !Array.isArray(snapshot) ? snapshot.generation : 0, etag: stored?.etag, stored: !!stored };
}
/** What changed on the public site since the last scan, as the events a scan would queue. */
function changesSince(snapshot: Snapshot, current: Publication[], generation: string): DeliveryEvent[] {
 const prior = new Map(snapshot.publications.map(publication => [publication.url, publication]));
 // A renamed post's old address redirects; it is the same publication, not a removal.
 const present = new Set(current.flatMap(publication => [publication.url, ...(publication.previousUrls ?? [])]));
 const events: DeliveryEvent[] = [];
 for (const publication of current) {
  const old = prior.get(publication.url) ?? (publication.previousUrls ?? []).map(url => prior.get(url)).find(Boolean);
  if ((!snapshot.stored && publication.syndicateTo.length) || (snapshot.stored && (!old || ![publication.revision, publication.sizedRevision].includes(old.revision) || JSON.stringify(old.syndicateTo) !== JSON.stringify(publication.syndicateTo)))) {
   const event = eventFor(publication, old, 'publish', generation);
   if (event.targets.length || event.syndicateTo.length) events.push(event);
  }
 }
 for (const old of snapshot.publications) if (!present.has(old.url) && old.targets.length) events.push(eventFor(old, undefined, 'remove', generation));
 return events;
}
async function writeSnapshot(bucket: R2Bucket, snapshot: Snapshot, current: Publication[]): Promise<void> {
 const written = await bucket.put(MANIFEST_KEY, JSON.stringify({ publications: current, generation: snapshot.generation + 1 }), { onlyIf: snapshot.etag ? { etagMatches: snapshot.etag } : { etagDoesNotMatch: '*' } });
 if (!written) throw new DeliveryError('Publication scan raced another scan', true);
}

/** First run seeds history without broadcasting old links; explicit syndication requests are retained. */
export async function reconcilePublications(bucket: R2Bucket, current: Publication[], now = Date.now()): Promise<void> {
 if (current.length > 5000) throw new DeliveryError('Publication manifest is too large', false);
 const snapshot = await readSnapshot(bucket);
 for (const event of changesSince(snapshot, current, `scan:${snapshot.generation + 1}`)) await queueTransition(bucket, event, now);
 await writeSnapshot(bucket, snapshot, current);
}

function revisionFromHtml(html: string): string | undefined {
 let revision: string | undefined;
 function visit(node: Nodes): void {
  if (node.type === 'element' && node.tagName === 'meta' && node.properties.name === 'publishing-revision' && typeof node.properties.content === 'string') revision = node.properties.content;
  if ('children' in node) node.children.forEach(visit);
 }
 visit(fromHtml(html)); return revision;
}
export interface SyndicationReceipt {
 status: 'sending' | 'sent'; startedAt: number; leaseUntil: number; url?: string; draft?: string;
 /** A reviewed thread, kept like `draft` so a retry sends what was reviewed. */
 thread?: string[];
 /** The thread's posts sent so far, so a retry continues instead of starting over. */
 parts?: SentPart[];
 /** Set when posts were added to a thread already sent: the first added post, and when. */
 continued?: { from: number; at: string };
 /** The photos chosen for this copy, so a retry sends the same ones. */
 photos?: SyndicationPhoto[];
}
/** What a manual send chose: its text, its photos, and the photos already read for it. */
export interface SyndicationChoice { draft?: string | string[]; photos?: SyndicationPhoto[]; prepared?: PreparedPhoto[] }
/** Up to `count` photos on each post of a thread, in order. */
function firstPerPost<T extends { post?: number }>(photos: T[], count: number): T[] {
 const seen = new Map<number, number>();
 return photos.filter(photo => { const n = (seen.get(photo.post ?? 0) ?? 0) + 1; seen.set(photo.post ?? 0, n); return n <= count; });
}
export async function syndicationReceiptKey(source: string, service: Service): Promise<string> {
 return `private/syndication/${await hash(`${source}\0${service}`)}.json`;
}
export async function readSyndicationReceipt(bucket: R2Bucket, source: string, service: Service, previousSources: string[] = []): Promise<SyndicationReceipt | undefined> {
 const stored = await bucket.get(await syndicationReceiptKey(source, service));
 if (stored) return stored.json<SyndicationReceipt>();
 // A post sent before its slug changed was sent under its old address.
 for (const previous of previousSources) {
  const receipt = await bucket.get(await syndicationReceiptKey(previous, service));
  const sent = receipt ? await receipt.json<SyndicationReceipt>() : undefined;
  if (sent?.status === 'sent' && sent.url) return sent;
 }
}
export async function syndicationOnce(bucket: R2Bucket, event: DeliveryEvent, service: Service, config: SyndicationConfig, fetcher: PublicFetcher, now: () => number, draft?: string | string[], choice: SyndicationChoice & { sources?: PhotoSources } = {}): Promise<string> {
 const identity = await hash(`${event.source}\0${service}`);
 const key = `private/syndication/${identity}.json`;
 const stored = await bucket.get(key);
 const receipt = stored ? await stored.json<SyndicationReceipt>() : undefined;
 // A retry keeps the photos of the first attempt; automatic sends take the first four of each post.
 const photos = receipt?.photos ?? choice.photos ?? firstPerPost(photosFor(event.photos ?? [], service), PHOTO_LIMITS[service].count);
 if (receipt?.status === 'sent' && receipt.url) return receipt.url;
 if (!receipt && event.previousSources?.length) {
  // Never send a renamed post again: a receipt under an old address is this post's receipt.
  const moved = await readSyndicationReceipt(bucket, event.source, service, event.previousSources);
  if (moved?.status === 'sent' && moved.url) {
   await bucket.put(key, JSON.stringify(moved), { onlyIf: { etagDoesNotMatch: '*' } });
   return moved.url;
  }
 }
 if (receipt && receipt.leaseUntil > now()) throw new DeliveryError('Syndication is leased', true);
 // Mastodon keeps idempotency keys for one hour. Never risk a duplicate outside that window.
 const startedAt = receipt?.startedAt ?? now();
 if (service === 'mastodon' && now() - startedAt >= 45 * 60_000) throw new DeliveryError('Mastodon outcome requires manual reconciliation', false);
 // The first reviewed text wins through retries, whether a post or a thread.
 // Automatic sends use the copy stored on the post, if it has one: the network's own first.
 const chosen = choice.draft ?? draft ?? event.threads?.[service] ?? event.thread;
 const offered = Array.isArray(chosen) ? (chosen.length > 1 ? { thread: chosen } : { draft: chosen[0] }) : { draft: chosen };
 const original = receipt?.thread?.length ? { thread: receipt.thread } : receipt?.draft !== undefined ? { draft: receipt.draft } : offered;
 // Read and fit the photos before claiming, so a photo that cannot be sent leaves nothing to review.
 const media = photos.length ? (choice.prepared && choice.photos === photos ? choice.prepared : await preparePhotos(service, photos, choice.sources ?? {})) : undefined;
 const kept = { ...original, ...(photos.length ? { photos } : {}), ...(receipt?.continued ? { continued: receipt.continued } : {}) };
 let parts = receipt?.parts ?? [];
 let claim = await bucket.put(key, JSON.stringify({ status: 'sending', startedAt, leaseUntil: now() + 300_000, ...kept, ...(parts.length ? { parts } : {}) }), { onlyIf: stored ? { etagMatches: stored.etag } : { etagDoesNotMatch: '*' } });
 if (!claim) throw new DeliveryError('Syndication claim raced', true);
 const progress = { parts, async save(sent: SentPart[]) {
  parts = sent;
  // Each saved post also renews the lease, so a long thread is not claimed twice.
  const saved = await bucket.put(key, JSON.stringify({ status: 'sending', startedAt, leaseUntil: now() + 300_000, ...kept, parts }), { onlyIf: { etagMatches: claim!.etag } });
  if (!saved) throw new DeliveryError('Syndication receipt raced', true);
  claim = saved;
 } };
 // A copy nobody reviewed is written from the owner's template for this network.
 const template = (await readTemplates(bucket))[service];
 const card = await articleCard(bucket, event, service, config, fetcher, parts.length > 0, choice.sources);
 const url = await syndicate(service, { url: event.source, text: event.text, title: event.title, published: event.published, idempotencyKey: identity, template, ...original, ...(receipt?.continued ? { continued: receipt.continued } : {}), media, ...(card ? { card } : {}), ...(event.warning ? { warning: event.warning } : {}), ...(warningsFor(event, service) ? { postWarnings: warningsFor(event, service) } : {}) }, config, fetcher, progress);
 const saved = await bucket.put(key, JSON.stringify({ status: 'sent', startedAt, leaseUntil: 0, url, ...kept, ...(parts.length ? { parts } : {}) }), { onlyIf: { etagMatches: claim.etag } });
 if (!saved) throw new DeliveryError('Syndication receipt raced', true);
 return url;
}

/**
 * An article's Bluesky post always carries a link card with the article's title, description and
 * main picture. With the site's AT Protocol records switched on, the card also names its
 * Standard.site records, written first; if they can't be written, the plain card goes out.
 */
async function articleCard(bucket: R2Bucket, event: DeliveryEvent, service: Service, config: SyndicationConfig, fetcher: PublicFetcher, resuming: boolean, sources?: PhotoSources): Promise<LinkCard | undefined> {
 const document = event.document;
 if (service !== 'bluesky' || !document || resuming) return;
 const plain = async (): Promise<LinkCard> => {
  // A picture that can't be read or shrunk leaves the card without one.
  const image = document.cover ? (await preparePhotos('bluesky', [{ url: document.cover.url, alt: document.cover.alt ?? '' }], sources ?? {}).catch(() => []))[0] : undefined;
  return { uri: event.source, title: document.title, description: document.description ?? '', ...(image ? { image } : {}) };
 };
 if (!config.atproto || !config.bluesky) return plain();
 return standardSiteCard(bucket, config.bluesky, { url: event.source, document }, { fetcher, photos: sources }).catch(() => {
  console.warn(JSON.stringify({ event: 'standard_site_card_fallback' }));
  return plain();
 });
}

/** What the syndicate page edits on the post: alt text and thread post by photo URL, and the thread. */
/** A network's own content warning for each post, where it has them; else every post goes under the site's. */
export const warningsFor = (event: Pick<DeliveryEvent, 'warnings'>, service: Service): string[] | undefined => service === 'mastodon' && event.warnings?.mastodon?.length ? event.warnings.mastodon : undefined;
export interface SyndicationEdits { alts?: Record<string, string>; photoPosts?: Record<string, number>; thread?: string[];
 /** A network's own copy, when the networks' differ; an empty one removes it. */
 threads?: Partial<Record<Service, string[]>>;
 /** A network's own placement by photo URL, a photo it leaves out missing; an empty one removes it. */
 networkPhotoPosts?: Partial<Record<Service, Record<string, number>>>;
 /** Mastodon's own content warning for each post; null goes back to the site's. */
 warnings?: Partial<Record<'mastodon', string[] | null>> }
/**
 * Save the social links on the post. `edits` also saves alt text, the thread, and which
 * post each photo goes on, as edited while syndicating, in the same commit.
 */
export async function recordSyndicationResults(config: PublishingConfig, event: DeliveryEvent, progress: DeliveryProgress, fetcher: typeof fetch, edits: SyndicationEdits = {}): Promise<boolean> {
 const alts = edits.alts ?? {};
 // A thread is saved as every one of its posts, first post first, so the post links the whole thread.
 const urls: string[] = [];
 for (const [service, url] of Object.entries(progress.syndication) as [Service, string][]) {
  const receipt = config.state ? await readSyndicationReceipt(config.state, event.source, service, event.previousSources) : undefined;
  const parts = receipt?.status === 'sent' && receipt.url === url ? receipt.parts?.map(part => part.url) ?? [] : [];
  urls.push(url, ...parts.filter(part => part !== url));
 }
 if (!urls.length && !edits.alts && !edits.thread && !edits.photoPosts && !edits.threads && !edits.networkPhotoPosts && !edits.warnings) return true;
 if (!event.sourcePath) return false;
 const store = createGitHubStore(config, fetcher);
 const head = await store.head();
 const file = await store.read(event.sourcePath);
 if (!file) return false;
 const [folder,name] = splitPath(file.path);
 const post = parsePost(file.content, folder, name);
 if (!visible(post) || await publicationRevision(post) !== event.revision) return false;
 const properties = readDocument(file.content).properties;
 const existing = properties.syndication ?? [];
 // A post already linked under another form of the same URL (Bluesky DID vs handle) is not added twice.
 const known = new Set(existing.map(value => syndicationKey(String(value))));
 const missing = urls.filter(url => !known.has(syndicationKey(url)));
 const attached = editorPhotos(properties);
 const changedAlts = attached.some(photo => alts[photo.url] !== undefined && alts[photo.url] !== photo.alt);
 // Pictures from the text the copies carry: rewritten with a new placement, else kept with any new alt text.
 const oldCopyPhotos = storedCopyPhotos(properties);
 const placing = !!edits.photoPosts || !!edits.networkPhotoPosts;
 const attachedUrls = new Set(attached.map(photo => photo.url));
 const copyPhotos = placing ? Object.keys(alts).filter(url => !attachedUrls.has(url)).map(url => ({ url, alt: altText(alts[url]) })) : oldCopyPhotos.map(photo => ({ ...photo, alt: alts[photo.url] !== undefined ? altText(alts[photo.url]) : photo.alt }));
 const copyPhotoValues = copyPhotos.map(photo => photo.alt ? { value: photo.url, alt: photo.alt } : photo.url);
 const changedCopyPhotos = JSON.stringify(copyPhotoValues) !== JSON.stringify(properties[COPY_PHOTO_PROPERTY] ?? []);
 // The placement properties run over the attached photos, then the text's.
 const stored = [...attached, ...copyPhotos];
 const oldStored = [...attached, ...oldCopyPhotos];
 // The thread and photo placement are stored only when they differ from what the post has.
 const oldPosts = storedPhotoPosts(properties);
 const oldPostOf = new Map(oldStored.map((photo, index) => [photo.url, oldPosts[index] ?? 0]));
 const photoPosts = edits.photoPosts ? stored.map(photo => edits.photoPosts![photo.url] ?? oldPostOf.get(photo.url) ?? 0) : undefined;
 const thread = edits.thread && JSON.stringify(edits.thread.length > 1 ? edits.thread : []) !== JSON.stringify(storedThread(properties) ?? []) ? edits.thread : undefined;
 const placed = photoPosts && JSON.stringify(photoPosts.some(Boolean) ? photoPosts : []) !== JSON.stringify(oldPosts.some(Boolean) ? oldStored.map((_, index) => oldPosts[index] ?? 0) : []) ? photoPosts : undefined;
 const copies: ThreadEdits = { ...(thread ? { thread } : {}), ...(placed || (photoPosts && changedCopyPhotos) ? { photoPosts: photoPosts! } : {}), ...(changedCopyPhotos ? { copyPhotos: copyPhotoValues } : {}) };
 for (const service of services) {
  const own = edits.threads?.[service];
  if (own && JSON.stringify(own) !== JSON.stringify(storedThread(properties, service) ?? [])) copies.threads = { ...copies.threads, [service]: own };
  const at = edits.networkPhotoPosts?.[service];
  const next = at && (Object.keys(at).length ? stored.map(photo => at[photo.url] ?? -1) : []);
  if (next && JSON.stringify(next) !== JSON.stringify(properties[NETWORK_PHOTO_POST_PROPERTIES[service]] ?? [])) copies.networkPhotoPosts = { ...copies.networkPhotoPosts, [service]: next };
 }
 // A content warning is stored only when it differs from what the post has.
 const warnings = storedWarnings(properties);
 for (const [network, warning] of Object.entries(edits.warnings ?? {}) as ['mastodon', string[] | null | undefined][]) {
  if (warning !== undefined && JSON.stringify(warning) !== JSON.stringify(warnings[network] ?? null)) copies.warnings = { ...copies.warnings, [network]: warning };
 }
 const copied = Object.keys(copies).length > 0;
 if (!missing.length && !changedAlts && !copied) return true;
 const photo = changedAlts ? photosWithAlts(properties.photo ?? [], attached.map(photo => alts[photo.url] ?? photo.alt)) : undefined;
 const threaded = copied ? threadUpdate(copies) : { replace: {}, delete: [] };
 const message = missing.length ? `Record syndication links${changedAlts ? ' and photo alt text' : ''}${copied ? ' and thread' : ''}` : 'Save syndication thread';
 await store.write(file.path, updateDocument(file.content, { ...(missing.length ? { add: { syndication: missing } } : {}), replace: { ...(photo ? { photo } : {}), ...threaded.replace }, ...(threaded.delete.length ? { delete: threaded.delete } : {}) }), { sha: file.sha, expectedHead: head, message });
 return true;
}

/** Photos on the site's media host are read from its bucket; Images shrinks them. */
export function photoSources(config: PublishingConfig): PhotoSources {
 return { mediaBucket: config.mediaBucket, mediaBaseUrl: config.mediaBaseUrl, images: config.images };
}

export async function deliverPublication(config: PublishingConfig, bucket: R2Bucket, job: OutboxJob, checkpoint: (progress: DeliveryProgress) => Promise<void>, dependencies: { publicFetch?: PublicFetcher; gitFetch?: typeof fetch; now?: () => number } = {}): Promise<'done' | 'superseded'> {
 const fetcher = dependencies.publicFetch ?? safePublicFetch;
 const gitFetch = dependencies.gitFetch ?? fetch;
 const now = dependencies.now ?? Date.now;
 const { event, progress } = job;
 let imported = false;
 let linked = new Set<Service>();
 const source = publicUrl(event.source);
 if (source.origin !== new URL(config.me).origin || !/^[a-f0-9]{64}$/.test(event.revision)) throw new DeliveryError('Invalid source identity', false);
 if (event.sourcePath) {
  const file = await createGitHubStore(config, gitFetch).read(event.sourcePath);
  if (!file) { if (event.action === 'publish') return 'superseded'; }
  else {
   const [folder,name] = splitPath(file.path); const post = parsePost(file.content, folder, name);
   // An archive import is never sent, even if a job for it reached the queue some other way.
   if (isArchiveImport(post)) return 'superseded';
   imported = !!post.properties?.['pesos-source']?.length;
   // A renamed post that already links its social copies is not sent again.
   if (event.previousSources?.length) linked = new Set(services.filter(service => (post.syndication ?? []).some(link => { try { return new URL(link).origin === (service === 'bluesky' ? 'https://bsky.app' : new URL(config.syndication?.mastodon?.instance ?? 'https://social.coop').origin); } catch { return false; } })));
   if (event.action === 'publish' ? (!visible(post) || await publicationRevision(post) !== event.revision) : visible(post)) return 'superseded';
  }
 }
 const response = await fetcher(source.href, { cache: 'no-store', redirect: 'manual', headers: { Accept: 'text/html' } });
 if (event.action === 'remove') {
  if (![404,410].includes(response.status)) throw new DeliveryError('Removal is not public yet', true);
 } else if (response.status !== 200 || revisionFromHtml(await response.text()) !== event.revision) throw new DeliveryError('Intended revision is not public yet', true);
 let budget = 8;
 for (const target of event.targets) {
  if (progress.webmentions.includes(target) || progress.webmentionFailures?.[target]) continue;
  if (--budget < 0) throw new DeliveryError('Continue delivery next batch', true);
  await checkpoint(progress);
  try { await sendWebmention(event.source, target, fetcher); }
  catch (cause) {
   if (!(cause instanceof DeliveryError) || cause.retryable) throw cause;
   (progress.webmentionFailures ??= {})[target] = 'rejected_or_unsupported';
   await checkpoint(progress); continue;
  }
  progress.webmentions.push(target); await checkpoint(progress);
 }
 for (const service of event.action === 'publish' && !imported ? event.syndicateTo : []) {
  if (progress.syndication[service] || linked.has(service)) continue;
  if (!config.syndication?.[service]) throw new DeliveryError('Provider credentials are not configured', true);
  progress.syndicationStartedAt[service] ??= now(); await checkpoint(progress);
  progress.syndication[service] = await syndicationOnce(bucket, event, service, config.syndication ?? {}, fetcher, now, undefined, { sources: photoSources(config) });
  await checkpoint(progress);
 }
 await recordSyndicationResults(config, event, progress, gitFetch);
 return 'done';
}

const SWITCH_KEY = 'private/settings/delivery.json';
/** Whether queued posts are sent. The owner turns this on and off on /account; it starts off. */
export async function deliveryOn(bucket: R2Bucket): Promise<boolean> {
 const stored = await bucket.get(SWITCH_KEY);
 return stored ? (await stored.json<{ on?: boolean }>()).on === true : false;
}
export async function setDeliveryOn(bucket: R2Bucket, on: boolean, now = Date.now()): Promise<void> {
 await bucket.put(SWITCH_KEY, JSON.stringify({ on, changedAt: now }));
}

async function publicManifest(me: string, fetcher: PublicFetcher): Promise<Publication[]> {
 const response = await fetcher(new URL('/publishing.json', me).href, { cache: 'no-store', redirect: 'manual' });
 if (!response.ok) throw new Error();
 const manifest = await response.json() as { version: number; publications: Publication[] };
 if (manifest.version !== 1 || !Array.isArray(manifest.publications) || manifest.publications.some(item => !item || new URL(item.url).origin !== new URL(me).origin || !/^[a-f0-9]{64}$/.test(item.revision) || !Array.isArray(item.targets) || !Array.isArray(item.syndicateTo))) throw new Error();
 return manifest.publications;
}

/** What built up while sending was off and is not in the queue: posts changed since the last scan. */
export interface DeliveryBacklog { posts: number; links: number; copies: number }
export async function deliveryBacklog(config: PublishingConfig, fetcher: PublicFetcher = safePublicManifestFetch): Promise<DeliveryBacklog> {
 const events = changesSince(await readSnapshot(config.state!), await publicManifest(config.me, fetcher), 'count');
 return { posts: events.length, links: events.reduce((sum, event) => sum + event.targets.length, 0), copies: events.reduce((sum, event) => sum + event.syndicateTo.length, 0) };
}
/** Forget that backlog: the site as it is now becomes the starting point, so only later changes are sent. */
export async function skipDeliveryBacklog(config: PublishingConfig, fetcher: PublicFetcher = safePublicManifestFetch): Promise<void> {
 const current = await publicManifest(config.me, fetcher);
 if (current.length > 5000) throw new DeliveryError('Publication manifest is too large', false);
 await writeSnapshot(config.state!, await readSnapshot(config.state!), current);
}
/** Empty the queue without sending anything in it. */
export async function clearDeliveryQueue(bucket: R2Bucket, now = Date.now()): Promise<number> {
 let cleared = 0;
 for (const job of await listQueue(bucket)) if (await setAsideJob(bucket, job.id, now) === 'changed') cleared++;
 return cleared;
}

/**
 * Keep the site's AT Protocol records in step with the live site's posts: the Standard.site
 * publication and a document per article, and a bookmark record per bookmark. Runs on the same
 * cron as delivery, from the same `/publishing.json` each build writes, but on its own switch
 * (`PUBLISHING_ATPROTO`), since it posts nothing to anyone's timeline.
 */
export async function processAtproto(config?: PublishingConfig, dependencies: { publicFetch?: PublicFetcher } = {}): Promise<{ skipped: true } | Awaited<ReturnType<typeof syncAtprotoRecords>>> {
 if (!config?.state || !config.syndication?.atproto || !config.syndication.bluesky) return { skipped: true };
 const fetcher = dependencies.publicFetch ?? safePublicFetch;
 const publications = await publicManifest(config.me, dependencies.publicFetch ?? safePublicManifestFetch);
 return syncAtprotoRecords(config.state, config.syndication.bluesky, publications, { fetcher, photos: photoSources(config) });
}

export async function processPublishing(config?: PublishingConfig, dependencies: { publicFetch?: PublicFetcher; gitFetch?: typeof fetch; now?: () => number } = {}): Promise<{ processed: number; failed: number }> {
 if (!config?.state || !await deliveryOn(config.state)) return { processed: 0, failed: 0 };
 const fetcher = dependencies.publicFetch ?? safePublicFetch;
 try { await reconcilePublications(config.state, await publicManifest(config.me, dependencies.publicFetch ?? safePublicManifestFetch), dependencies.now?.()); }
 catch (error) { console.warn(JSON.stringify({ event: 'publishing_manifest_retry', reason: error instanceof Error ? error.message : 'unknown' })); }
 return processOutbox(config.state, (job, checkpoint) => deliverPublication(config, config.state!, job, checkpoint, dependencies), { now: dependencies.now, limit: 3, maxAttempts: 20 });
}
