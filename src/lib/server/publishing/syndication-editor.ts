import type { Post } from '../../posts-types';
import { isPublicPost } from '../parse-post';
import type { AuthRPC, IndieAuthEnvironment, SessionInfo } from '../indieauth/contracts';
import { authSettings, authStore } from '../indieauth/contracts';
import { ProtocolError } from './auth';
import { sameOrigin } from '../form-origin';
import type { PublishingConfig } from './micropub';
import { publicationForPost, type Publication } from './publication';
import { photoSources, readSyndicationReceipt, recordSyndicationResults, syndicationOnce, type SyndicationEdits } from './delivery';
import { photosFor } from '../../thread-photos';
import { preparePhotos, type PreparedPhoto, type SyndicationPhoto } from './syndication-photos';
import { DeliveryError } from './public-fetch';
import { characterCount, PHOTO_LIMITS } from '../../social-text';
import { maxThreadPosts, syndicationKey, syndicationText, syndicationThread } from './syndication';
import { safePublicFetch, type PublicFetcher } from './public-fetch';
import type { DeliveryEvent, DeliveryProgress } from './outbox';
import { readTemplates } from './syndication-templates';
import { oneLine, warningOf } from './syndication-thread';

export type Service = 'bluesky' | 'mastodon';
const services: Service[] = ['bluesky', 'mastodon'];
const names = { bluesky: 'Bluesky', mastodon: 'Mastodon' };
export interface Destination {
 service: Service; name: string; links: string[]; limit: number;
 /** The first post's text; `thread` holds every post. */
 draft: string;
 /** The posts to send, one or more. A retry shows the thread that was reviewed. */
 thread: string[];
 available: boolean; pending: boolean;
 /** Posts being added to a sent thread that have not gone out yet, after a send that was not confirmed. */
 continuing?: string[];
 /** A send recorded here whose link is not yet saved on the post. */
 unrecorded: boolean;
 /**
  * The content warning the site writes when an AI wrote some of the post ("Some AI"), empty when
  * it writes none. Only Mastodon has content warnings.
  */
 warning?: string;
 /** The content warning each post of `thread` goes out under, empty for none: the post's own, else the site's. */
 warnings?: string[];
}

/** Use the same owner session as /account, without minting an access token. */
export async function editorSession(request: Request, env: IndieAuthEnvironment, rpc: AuthRPC | undefined = authStore(env)): Promise<SessionInfo | null> {
 const settings = authSettings(env);
 if (!settings || !rpc || new URL(request.url).origin !== new URL(settings.issuer).origin) return null;
 const token = request.headers.get('cookie')?.split(';').map(part => part.trim()).find(part => part.startsWith('__Host-indieauth-session='))?.slice('__Host-indieauth-session='.length);
 return token ? rpc.invoke('session', { token }) : null;
}
export async function validateEditorSubmission(request: Request, session: SessionInfo | null, csrf: unknown): Promise<void> {
 if (!session) throw new ProtocolError(401, 'invalid_token', 'Sign in to syndicate this post.');
 if (!sameOrigin(request) || typeof csrf !== 'string' || csrf.length > 4096) throw new ProtocolError(403, 'invalid_request', 'Reload the page and try again.');
 const hashes = await Promise.all([csrf, session.csrf].map(value => crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))));
 const a = new Uint8Array(hashes[0]), b = new Uint8Array(hashes[1]);
 let difference = 0;
 for (let i = 0; i < a.length; i++) difference |= a[i] ^ b[i];
 if (difference) throw new ProtocolError(403, 'invalid_request', 'Reload the page and try again.');
}
export function assertSyndicatable(post: Post): void {
 if (post.draft || !isPublicPost(post)) throw new ProtocolError(409, 'invalid_request', 'Only published public posts can be syndicated.');
 if (post.type === 'like' || post.type === 'repost') throw new ProtocolError(409, 'invalid_request', 'Like and repost actions use their original social workflow.');
}
export function recordedLinks(post: Post, service: Service, config: PublishingConfig): string[] {
 const origin = service === 'bluesky' ? 'https://bsky.app' : new URL(config.syndication?.mastodon?.instance ?? 'https://social.coop').origin;
 const links = new Map<string, string>();
 for (const value of Array.isArray(post.syndication) ? post.syndication : []) {
  try { const link = new URL(value); if (link.protocol !== 'https:' || link.origin !== origin || link.username || link.password) continue; }
  catch { continue; }
  // The first form of a link wins, so a saved handle URL hides the DID URL of the same post.
  if (!links.has(syndicationKey(value))) links.set(syndicationKey(value), value);
 }
 return [...links.values()];
}
export async function editorDestinations(config: PublishingConfig, post: Post): Promise<Destination[]> {
 assertSyndicatable(post);
 const publication = await publicationForPost(post, config.me);
 const templates = await readTemplates(config.state);
 return Promise.all(services.map(async service => {
  const receipt = config.state ? await readSyndicationReceipt(config.state, publication.url, service, publication.previousUrls) : undefined;
  const saved = recordedLinks(post, service, config);
  const sent = receipt?.url ? recordedLinks({ ...post, syndication: [receipt.url, ...(receipt.parts ?? []).map(part => part.url)] }, service, config) : [];
  // Adding to a sent thread stopped partway: the posts still to go.
  const continuing = receipt?.status === 'sending' && receipt.continued ? (receipt.thread ?? []).slice(Math.max(receipt.parts?.length ?? 0, receipt.continued.from)) : undefined;
  // The receipt keeps the URL as sent; the post may store another form of it (Bluesky DID vs handle).
  const links = recordedLinks({ ...post, syndication: [...saved, ...sent] }, service, config);
  const limit = service === 'bluesky' ? 300 : 500;
  // A send in progress shows what it is sending; otherwise the post's stored thread, or one generated post.
  const thread = receipt?.thread?.length ? receipt.thread : receipt?.draft === undefined && (publication.threads?.[service] ?? publication.thread) ? (publication.threads?.[service] ?? publication.thread)! : [receipt?.draft ?? syndicationText({ ...publication, idempotencyKey: 'preview', template: templates[service] }, limit, service === 'bluesky' ? 3000 : Infinity, service)];
  return { service, name: names[service], links, unrecorded: links.length > saved.length, available: !!config.state && !!config.syndication?.[service],
   pending: receipt?.status === 'sending', limit, draft: thread[0], thread, ...(continuing?.length ? { continuing } : {}),
   // Mastodon posts go out under this content warning; Bluesky has none, so its text opens with it.
   ...(service === 'mastodon' ? { warning: publication.warning ?? '', warnings: thread.map((_, index) => publication.warnings?.mastodon ? warningOf(publication.warnings.mastodon, index) : publication.warning ?? '') } : {}) };
 }));
}

/** The whole post as plain text with its link, for splitting into a thread on the page. */
export async function threadSource(config: PublishingConfig, post: Post): Promise<{ text: string; link: string; stored: boolean }> {
 const publication = await publicationForPost(post, config.me);
 return { text: [publication.title, publication.text].filter(Boolean).join('\n\n').trim(), link: publication.url, stored: !!publication.thread || !!publication.threads };
}

/**
 * What a save or a send keeps on the post: one shared thread while the networks' copies are the
 * same, else each network's own; and where the photos go, per network once that differs or a
 * photo is left out.
 */
export function copyEdits(threads: Partial<Record<Service, string[]>>, photos: SyndicationPhoto[], post: SyndicationPhoto[] = photos): SyndicationEdits {
 const involved = services.filter(service => threads[service]);
 const first = involved[0];
 if (!first) return {};
 const same = involved.every(service => JSON.stringify(threads[service]) === JSON.stringify(threads[first]));
 const places = involved.map(service => Object.fromEntries(photosFor(photos, service).map(photo => [photo.url, photo.post ?? 0])));
 // One placement says it all when every network puts every chosen photo on the same post.
 // A photo the post had placed and that now goes nowhere is left out per network, which only those properties can say.
 const placedBefore = post.filter(photo => !photo.on || Object.keys(photo.on).length);
 const plain = places.every(place => JSON.stringify(place) === JSON.stringify(places[0])) && photos.every(photo => photo.url in places[0]) && placedBefore.every(photo => photo.url in places[0]);
 return {
  alts: Object.fromEntries(photos.map(photo => [photo.url, photo.alt])),
  thread: same ? threads[first]! : [],
  threads: Object.fromEntries(involved.map(service => [service, same ? [] : threads[service]!])),
  photoPosts: places[0],
  networkPhotoPosts: Object.fromEntries(involved.map((service, index) => [service, plain ? {} : places[index]]))
 };
}

/**
 * Mastodon's content warnings as submitted, one per post, as an edit: kept as the post's own when
 * any differs from the one the site writes, else removed so the site's applies again. Kept short:
 * one value when every post has the same, as a post past the end takes the last one. Not
 * submitted, nothing changes.
 */
export function warningEdits(publication: Pick<Publication, 'warning'>, submitted: unknown): SyndicationEdits['warnings'] {
 const list = typeof submitted === 'string' ? [submitted] : Array.isArray(submitted) ? submitted : [];
 if (!list.length || list.length > maxThreadPosts || list.some(value => typeof value !== 'string')) return undefined;
 const warnings = (list as string[]).map(oneLine);
 if (warnings.every(warning => warning === (publication.warning ?? ''))) return { mastodon: null };
 while (warnings.length > 1 && warnings.at(-1) === warnings.at(-2)) warnings.pop();
 return { mastodon: warnings };
}

/** Save the copies and their photo placement on the post without sending, so other clients see them. */
export async function saveEditorThread(config: PublishingConfig, post: Post, revision: string, drafts: Partial<Record<Service, string[]>>, submittedPhotos: unknown, gitFetch: typeof fetch = fetch, warning?: unknown): Promise<string> {
 assertSyndicatable(post);
 const publication = await publicationForPost(post, config.me);
 if (revision !== publication.revision) throw new ProtocolError(409, 'invalid_request', 'The original post changed. Reload to review the latest version.');
 const threads = Object.fromEntries(services.filter(service => drafts[service]?.length).map(service => [service, drafts[service]!])) as Partial<Record<Service, string[]>>;
 const all = Object.values(threads);
 if (!all.length || all.some(posts => posts.length > maxThreadPosts || posts.some(text => typeof text !== 'string' || !text.trim() || text.length > 10000))) throw new ProtocolError(422, 'invalid_request', `A thread has 1–${maxThreadPosts} posts, none of them empty.`);
 const photos = chosenPhotos(publication.photos ?? [], submittedPhotos, ownMedia(config));
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: [], text: publication.text, published: publication.published, sourcePath: publication.sourcePath };
 const saved = await recordSyndicationResults(config, event, { webmentions: [], syndication: {}, syndicationStartedAt: {} }, gitFetch, { ...copyEdits(threads, photos, publication.photos ?? []), warnings: warningEdits(publication, warning) });
 if (!saved) throw new ProtocolError(409, 'invalid_request', 'The original post changed. Reload to review the latest version.');
 return all.some(posts => posts.length > 1) ? 'Thread saved to the post.' : 'Saved. The post has no thread now.';
}

/** A submitted draft as its list of posts; a single string is a one-post thread. */
const threadOf = (draft: string | string[] | undefined): string[] => draft === undefined ? [] : Array.isArray(draft) ? draft : [draft];

/** A picture on the site's own media host, as an upload from the syndicate page is: a picture for the copies alone. */
export function ownMedia(config: Pick<PublishingConfig, 'mediaBaseUrl'>): (url: string) => boolean {
 return url => {
  if (!config.mediaBaseUrl) return false;
  try {
   const base = new URL(config.mediaBaseUrl), link = new URL(url);
   return link.protocol === 'https:' && link.origin === base.origin && link.pathname.startsWith(base.pathname) && !link.search && !link.hash && !link.username && !link.password;
  } catch { return false; }
 };
}

/** A photo as the syndicate page shows it: the post's photo, its alt text, and the thread post it goes with. */
export interface ChosenPhoto extends SyndicationPhoto { post?: number }
/** The post's photos, with alt text, to show on the syndicate page. */
export async function postPhotos(config: PublishingConfig, post: Post): Promise<SyndicationPhoto[]> {
 return (await publicationForPost(post, config.me)).photos ?? [];
}
/**
 * The photos a submission chose, checked against the post: each one is the post's own,
 * once, with one line of alt text. Alt text may differ from the post's; it is saved back.
 * A picture uploaded for the copies alone (`uploaded`) is taken too; it is kept with the copies.
 */
export function chosenPhotos(post: SyndicationPhoto[], submitted: unknown, uploaded: (url: string) => boolean = () => false): SyndicationPhoto[] {
 // Pictures offered from the text but placed nowhere (`on: {}`) go only when chosen.
 if (submitted === undefined) return post.filter(photo => !photo.on || Object.keys(photo.on).length).slice(0, PHOTO_LIMITS.bluesky.count);
 const invalid = () => new ProtocolError(422, 'invalid_request', 'The photos changed since you opened this page. Reload to review the latest version.');
 if (!Array.isArray(submitted)) throw invalid();
 const urls = new Set(post.map(photo => photo.url));
 const seen = new Set<string>();
 return submitted.map(item => {
  const photo = item as Partial<ChosenPhoto> | null;
  const index = (value: unknown) => Number.isInteger(value) && (value as number) >= 0 && (value as number) < maxThreadPosts;
  if (!photo || typeof photo.url !== 'string' || typeof photo.alt !== 'string' || !(urls.has(photo.url) || uploaded(photo.url)) || seen.has(photo.url) || (photo.post !== undefined && !index(photo.post))) throw invalid();
  // `on` names the post in each network's thread; a network it leaves out doesn't get the photo.
  if (photo.on !== undefined && (!photo.on || typeof photo.on !== 'object' || Array.isArray(photo.on) || Object.entries(photo.on).some(([service, post]) => !services.includes(service as Service) || !index(post)))) throw invalid();
  seen.add(photo.url);
  return { url: photo.url, alt: photo.alt.replace(/\s+/g, ' ').trim(), ...(photo.post ? { post: photo.post } : {}), ...(photo.on ? { on: { ...photo.on } } : {}) };
 });
}

/** Manual sends share automatic delivery's per-source receipts and GitHub writeback. */
export async function sendEditorDrafts(config: PublishingConfig, post: Post, revision: string, selected: unknown[], drafts: Partial<Record<Service, string | string[]>>, dependencies: { publicFetch?: PublicFetcher; gitFetch?: typeof fetch; now?: () => number; syncOnly?: boolean; photos?: unknown; warning?: unknown } = {}): Promise<string> {
 assertSyndicatable(post);
 if (!config.state) throw new ProtocolError(503, 'temporarily_unavailable', 'Syndication storage is unavailable.');
 const publication = await publicationForPost(post, config.me);
 if (revision !== publication.revision) throw new ProtocolError(409, 'invalid_request', 'The original post changed. Reload to review the latest version.');
 if ((!selected.length && !dependencies.syncOnly) || selected.some(service => !services.includes(service as Service))) throw new ProtocolError(422, 'invalid_request', 'Select Bluesky, Mastodon, or both.');
 const destinations = await editorDestinations(config, post);
 const chosen = dependencies.syncOnly ? [] : destinations.filter(destination => selected.includes(destination.service));
 const photos = dependencies.syncOnly ? [] : chosenPhotos(publication.photos ?? [], dependencies.photos, ownMedia(config));
 // The content warnings sent to Mastodon, one per post: as written on the page, else the post's, else the site's.
 const warnings = dependencies.syncOnly ? undefined : warningEdits(publication, dependencies.warning);
 const mastodonWarnings = (warnings ? warnings.mastodon : publication.warnings?.mastodon) ?? [publication.warning ?? ''];
 // Validate all destinations before sending any external request.
 for (const target of chosen) {
  if (target.links.length) continue;
  if (!target.available || target.pending) throw new ProtocolError(409, 'invalid_request', `${target.name} is unavailable or a previous send needs review.`);
  const posts = threadOf(drafts[target.service]);
  if (posts.length > maxThreadPosts) throw new ProtocolError(422, 'invalid_request', `A ${target.name} thread can have at most ${maxThreadPosts} posts.`);
  try {
   if (!posts.length || posts.some(draft => typeof draft !== 'string' || draft.length > 10000)) throw new Error();
   syndicationThread({ ...publication, idempotencyKey: 'validate', draft: posts[0], thread: posts }, target.service);
   // Mastodon counts a content warning toward each post's characters.
   if (target.service === 'mastodon' && posts.some((text, index) => characterCount(text, 'mastodon') + characterCount(warningOf(mastodonWarnings, index), 'mastodon') > target.limit)) throw new Error();
  } catch { throw new ProtocolError(422, 'invalid_request', posts.length > 1 ? `Each ${target.name} post must contain 1–${target.limit} characters.` : `The ${target.name} draft must contain 1–${target.limit} characters.`); }
 }
 // Read and fit every photo for every network before anything is sent.
 const prepared: Partial<Record<Service, PreparedPhoto[]>> = {};
 // Each network's own photos, each on its post there.
 const mine: Partial<Record<Service, SyndicationPhoto[]>> = {};
 for (const target of chosen) {
  mine[target.service] = photosFor(photos, target.service);
  if (target.links.length || !mine[target.service]!.length) continue;
  try { prepared[target.service] = await preparePhotos(target.service, mine[target.service]!, photoSources(config)); }
  catch (cause) { throw new ProtocolError(422, 'invalid_request', cause instanceof DeliveryError ? `${cause.message}. Nothing was posted.` : `The photos could not be read for ${target.name}. Nothing was posted.`); }
 }
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: [], text: publication.text, title: publication.title, published: publication.published, sourcePath: publication.sourcePath, ...(publication.previousUrls?.length ? { previousSources: publication.previousUrls } : {}), ...(publication.warning ? { warning: publication.warning } : {}), ...(publication.document ? { document: publication.document } : {}), warnings: { mastodon: mastodonWarnings } };
 const progress: DeliveryProgress = { webmentions: [], syndication: {}, syndicationStartedAt: {} };
 const messages: string[] = [];
 for (const target of chosen) {
  if (target.links.length) { messages.push(`${target.name} already syndicated.`); continue; }
  try {
   progress.syndication[target.service] = await syndicationOnce(config.state, event, target.service, config.syndication ?? {}, dependencies.publicFetch ?? safePublicFetch, dependencies.now ?? Date.now, threadOf(drafts[target.service]), { photos: mine[target.service] ?? [], prepared: prepared[target.service], sources: photoSources(config) });
   messages.push(`${target.name} sent.`);
  } catch { messages.push(`${target.name}: the send could not be confirmed. Check your social account before retrying.`); }
 }
 // Include prior successful sends so a failed GitHub write can be retried without posting again.
 for (const service of services) {
  const receipt = await readSyndicationReceipt(config.state, publication.url, service, publication.previousUrls);
  if (receipt?.status === 'sent' && receipt.url) progress.syndication[service] = receipt.url;
 }
 try {
  // What went out is kept on the post for every client: one thread, or each network's own when they differ.
  const sent = chosen.filter(target => !target.links.length && progress.syndication[target.service]);
  const synced = await recordSyndicationResults(config, event, progress, dependencies.gitFetch ?? fetch, sent.length
   ? { ...copyEdits(Object.fromEntries(sent.map(target => [target.service, threadOf(drafts[target.service])])), photos, publication.photos ?? []), warnings }
   : { alts: Object.fromEntries(photos.map(photo => [photo.url, photo.alt])), warnings });
  if (!synced) throw new Error('Original post changed');
  if (dependencies.syncOnly) messages.push('Syndication links synced to the original post.');
 } catch { messages.push('Social links are saved here, but the GitHub update failed. Use “Sync links to original post” to retry without sending again.'); }
 return messages.join(' ');
}
