/**
 * Carrying on a thread that was already sent: new posts go out as replies to the last post of
 * the post's copy on a network, and join its links. The syndicate page's "Add to thread".
 */
import type { Post } from '../../posts-types';
import { ProtocolError } from './auth';
import type { PublishingConfig } from './micropub';
import { publicationForPost } from './publication';
import { readSyndicationReceipt, recordSyndicationResults, syndicationOnce, syndicationReceiptKey, type SyndicationReceipt } from './delivery';
import { assertSyndicatable, editorDestinations, type Service } from './syndication-editor';
import { maxThreadPosts, syndicationThread, type SentPart } from './syndication';
import { blueskyAgent } from './bluesky-oauth';
import { DeliveryError, safePublicFetch, type PublicFetcher } from './public-fetch';
import type { DeliveryEvent, DeliveryProgress } from './outbox';

const names = { bluesky: 'Bluesky', mastodon: 'Mastodon' };
/** Stands in for a sent post whose words were not kept; it is never sent. */
const SENT = '…';

/** A sent post found again from its address, with what a reply to it needs. */
async function sentPart(service: Service, link: string, config: PublishingConfig, fetcher: PublicFetcher): Promise<SentPart> {
 const url = new URL(link), segments = url.pathname.split('/').filter(Boolean);
 if (service === 'mastodon') {
  const id = segments.at(-1) ?? '';
  if (!/^\d+$/.test(id)) throw new DeliveryError('The Mastodon post could not be found from its address', false);
  return { url: link, id };
 }
 const account = config.syndication?.bluesky;
 if (!account || segments[0] !== 'profile' || segments[2] !== 'post' || !segments[3]) throw new DeliveryError('The Bluesky post could not be found from its address', false);
 const agent = await blueskyAgent(account, fetcher);
 const query = new URLSearchParams({ repo: agent.did, collection: 'app.bsky.feed.post', rkey: segments[3] });
 const response = await agent.fetch(`${new URL(agent.service).origin}/xrpc/com.atproto.repo.getRecord?${query}`, { method: 'GET' });
 const record = response.ok ? await response.json().catch(() => null) as { uri?: unknown; cid?: unknown } | null : null;
 if (typeof record?.uri !== 'string' || typeof record.cid !== 'string' || !record.uri.startsWith(`at://${agent.did}/`)) throw new DeliveryError('The Bluesky post could not be read', true);
 return { url: link, id: record.uri, cid: record.cid };
}

/**
 * Add posts to the copies already sent. `additions` holds the new posts per network; a network
 * without a sent copy, or with a send still unconfirmed, is refused before anything goes out.
 */
export async function extendEditorThreads(config: PublishingConfig, post: Post, revision: string, additions: Partial<Record<Service, string[]>>, dependencies: { publicFetch?: PublicFetcher; gitFetch?: typeof fetch; now?: () => number } = {}): Promise<string> {
 assertSyndicatable(post);
 const bucket = config.state;
 if (!bucket) throw new ProtocolError(503, 'temporarily_unavailable', 'Syndication storage is unavailable.');
 const publication = await publicationForPost(post, config.me);
 if (revision !== publication.revision) throw new ProtocolError(409, 'invalid_request', 'The original post changed. Reload to review the latest version.');
 const fetcher = dependencies.publicFetch ?? safePublicFetch, now = dependencies.now ?? Date.now;
 const destinations = await editorDestinations(config, post);
 const chosen = destinations.filter(destination => additions[destination.service]?.length);
 if (!chosen.length) throw new ProtocolError(422, 'invalid_request', 'Write at least one post to add.');
 // Check every network before anything is sent.
 for (const target of chosen) {
  const added = additions[target.service]!;
  if (!target.available || (target.pending && !target.continuing) || !target.links.length) throw new ProtocolError(409, 'invalid_request', `${target.name} has no sent post to add to, or a previous send needs review.`);
  if (!target.continuing && target.links.length + added.length > maxThreadPosts) throw new ProtocolError(422, 'invalid_request', `A ${target.name} thread can have at most ${maxThreadPosts} posts.`);
  try {
   if (added.some(text => typeof text !== 'string' || text.length > 10000)) throw new Error();
   syndicationThread({ ...publication, idempotencyKey: 'validate', thread: [SENT, ...added] }, target.service);
  } catch { throw new ProtocolError(422, 'invalid_request', `Each ${target.name} post must contain 1–${target.limit} characters.`); }
 }
 const event: DeliveryEvent = { source: publication.url, revision: publication.revision, action: 'publish', targets: [], syndicateTo: [], text: publication.text, title: publication.title, published: publication.published, sourcePath: publication.sourcePath, ...(publication.previousUrls?.length ? { previousSources: publication.previousUrls } : {}) };
 const progress: DeliveryProgress = { webmentions: [], syndication: {}, syndicationStartedAt: {} };
 const messages: string[] = [];
 for (const target of chosen) {
  const service = target.service, added = additions[service]!;
  try {
   const key = await syndicationReceiptKey(publication.url, service);
   const stored = await bucket.get(key);
   const receipt = stored ? await stored.json<SyndicationReceipt>() : await readSyndicationReceipt(bucket, publication.url, service, publication.previousUrls);
   // A send that stopped partway carries on with the posts it was given, replying where it left off.
   if (receipt?.status === 'sending' && receipt.continued) {
    progress.syndication[service] = await syndicationOnce(bucket, event, service, config.syndication ?? {}, fetcher, now, undefined, { photos: [] });
    messages.push(`Added to the ${names[service]} thread.`);
    continue;
   }
   // What was sent: the receipt's posts when it kept them, else the links saved on the post.
   let parts: SentPart[] = receipt?.parts?.length ? [...receipt.parts] : target.links.map(url => ({ url, id: '' }));
   const complete = (part: SentPart) => !!part.id && (service === 'mastodon' || !!part.cid);
   // A reply names the thread's first post and the one before it; find those again if they were not kept.
   for (const index of new Set([0, parts.length - 1])) if (!complete(parts[index])) parts[index] = await sentPart(service, parts[index].url, config, fetcher);
   const words = receipt?.thread?.length ? receipt.thread : receipt?.draft !== undefined ? [receipt.draft] : [];
   const thread = [...parts.map((_, index) => words[index]?.trim() ? words[index] : SENT), ...added];
   const { photos: _photos, ...rest } = receipt ?? ({} as Partial<SyndicationReceipt>);
   const next: SyndicationReceipt = { ...rest, status: 'sending', startedAt: now(), leaseUntil: 0, url: parts[0].url, thread, parts, continued: { from: parts.length, at: new Date(now()).toISOString() } };
   delete next.draft;
   const claimed = await bucket.put(key, JSON.stringify(next), { onlyIf: stored ? { etagMatches: stored.etag } : { etagDoesNotMatch: '*' } });
   if (!claimed) throw new DeliveryError('Syndication claim raced', true);
   // The added posts carry no photos; the ones already sent keep theirs.
   progress.syndication[service] = await syndicationOnce(bucket, event, service, config.syndication ?? {}, fetcher, now, undefined, { photos: [] });
   messages.push(`Added to the ${names[service]} thread.`);
  } catch { messages.push(`${names[service]}: adding to the thread could not be confirmed. Check your social account before retrying.`); }
 }
 try {
  if (Object.keys(progress.syndication).length && !await recordSyndicationResults(config, event, progress, dependencies.gitFetch ?? fetch)) throw new Error('Original post changed');
 } catch { messages.push('The new posts went out, but their links could not be saved to the post. Use “Save links to the post” to retry.'); }
 return messages.join(' ');
}
