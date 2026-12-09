import { aiWarning } from '../../authorship';
import { renderPostDetails } from '../../utils/post-details';
import { fromHtml } from 'hast-util-from-html';
import type { Post } from '../../posts-types';
import { getPostPermalink } from '../../posts-types';
import { renderContentSync } from '../../utils/renderContent';
import { isPublicPost } from '../parse-post';
import { readableText, typedBullet } from './readable-text';
import { storedCopyPhotos, storedNetworkPhotoPosts, storedNetworkThreads, storedPhotoPosts, storedThread, storedWarnings } from './syndication-thread';
import { altInText } from '../../post-lead';

export interface Publication {
 url: string;
 revision: string;
 targets: string[];
 text: string;
 title?: string;
 published: string;
 syndicateTo: string[];
 sourcePath?: string;
 /** Addresses the post had before its slug changed. They redirect to `url`. */
 previousUrls?: string[];
 /** Photos attached to the post, with their alt text and the thread post each goes on, for social copies. */
 photos?: { url: string; alt: string; post?: number; on?: Partial<Record<'bluesky' | 'mastodon', number>> }[];
 /** The social copy, from the post's `syndication-thread`: a thread of posts, or one post written by hand. */
 thread?: string[];
 /** Said over a social copy when an AI wrote some of the post's words (`aiWarning`). */
 warning?: string;
 /** A network's own content warning for each post, from `syndication-content-warning-<network>`; it wins over `warning` there, and an empty one means none. */
 warnings?: Partial<Record<'mastodon', string[]>>;
 /** A network's own copy, from `syndication-thread-<network>`; it wins over `thread` there. */
 threads?: Partial<Record<'bluesky' | 'mastodon', string[]>>;
}
const CANONICAL = 'https://caseyagollan.com';

/** A content revision excludes delivery bookkeeping so recording a result is not a new send. */
export async function publicationRevision(post: Post): Promise<string> {
 const structured = Object.fromEntries(['like-of', 'repost-of', 'rsvp', 'location', 'start', 'end', 'slides', 'slides-embed', 'video-link', 'video-embed', 'conference', 'item', 'rating', 'best', 'worst', 'itinerary', 'ate', 'drank', 'checkin', 'read-of', 'read-status', 'watch-of', 'listen-of', 'play-of', 'jam-of', 'children', 'exercise', 'ingredient', 'yield', 'duration', 'audio', 'street-address', 'locality', 'region', 'country-name', 'url', 'note'].filter(key => post.properties?.[key] !== undefined).map(key => [key, post.properties![key]]));
 const state = JSON.stringify({
  ...(Object.keys(structured).length ? { structured } : {}),
  ...(post.microformatType && post.microformatType !== 'h-entry' ? { microformatType: post.microformatType } : {}),
  ...(post.channel ? { channel: post.channel } : {}),
  slug: post.slug, type: post.type, date: post.date, title: post.title ?? null,
  html: renderContentSync(post.content, post.contentFormat), summary: post.summary ?? null,
  category: post.category ?? null, photo: post.photo ?? [], video: post.video ?? [],
  bookmarkOf: post.bookmarkOf ?? null, inReplyTo: post.inReplyTo ?? null,
  draft: !!post.draft, postStatus: post.postStatus ?? 'published',
  visibility: post.visibility ?? 'public', deleted: !!post.deleted
 });
 const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(state));
 return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
}

type PublicationPhoto = NonNullable<Publication['photos']>[number];
const https = (value: string, site: string) => { try { const url = new URL(value, site); return url.protocol === 'https:' ? url.href : undefined; } catch { return undefined; } };

/**
 * Every picture of the post a social copy can carry, each where it goes: the attached photos, then
 * the pictures the copies were given from its text (`syndication-photo`), placed by the placement
 * properties, which run over both lists in that order. Then the rest of the text's pictures and its
 * `featured` one, offered on the syndicate page but on no post (`on: {}`) until placed there.
 */
export function copyPhotos(post: Pick<Post, 'photo' | 'properties' | 'content' | 'contentFormat'>, site: string): PublicationPhoto[] {
 const photoPosts = storedPhotoPosts(post.properties);
 // A network with a placement of its own puts each photo where that says; the other follows the shared one.
 const own = storedNetworkPhotoPosts(post.properties);
 const placement = (index: number) => Object.keys(own).length ? { on: Object.fromEntries((['bluesky', 'mastodon'] as const).map(network => [network, own[network] ? own[network]![index] : photoPosts[index] ?? 0]).filter(([, at]) => at !== undefined)) } : {};
 const placed = [...(post.photo ?? []).map(photo => ({ url: photo.url, alt: photo.alt ?? '' })), ...storedCopyPhotos(post.properties)];
 const photos: PublicationPhoto[] = placed.map((photo, index) => ({ photo, post: photoPosts[index] ?? 0, ...placement(index) })).filter(({ photo }) => /^https:\/\//.test(photo.url)).map(({ photo, post, ...where }) => ({ url: photo.url, alt: photo.alt.replace(/\s+/g, ' ').trim(), ...(post ? { post } : {}), ...where }));
 const seen = new Set(photos.map(photo => photo.url));
 const offer = (value: string, alt = '') => {
  const url = https(value, site);
  if (!url || seen.has(url)) return;
  seen.add(url);
  photos.push({ url, alt: alt.replace(/\s+/g, ' ').trim(), on: {} });
 };
 for (const value of post.properties?.featured ?? []) {
  const url = typeof value === 'string' ? value : value && typeof value === 'object' ? (value as { value?: unknown; url?: unknown }).value ?? (value as { url?: unknown }).url : undefined;
  if (typeof url === 'string') offer(url, (value as { alt?: unknown }).alt as string | undefined ?? altInText(post.content, url) ?? '');
 }
 const text = fromHtml(renderContentSync(post.content, post.contentFormat), { fragment: true });
 const visit = (node: { type: string; tagName?: string; properties?: Record<string, unknown>; children?: unknown[] }) => {
  if (node.type === 'element' && node.tagName === 'img' && typeof node.properties?.src === 'string') offer(node.properties.src, typeof node.properties.alt === 'string' ? node.properties.alt : '');
  for (const child of node.children ?? []) visit(child as typeof node);
 };
 visit(text as unknown as Parameters<typeof visit>[0]);
 return photos;
}

export async function publicationForPost(post: Post, origin = CANONICAL): Promise<Publication> {
 const site = new URL(origin).origin;
 const tree = fromHtml(renderContentSync(post.content, post.contentFormat) + renderPostDetails({ ...post, socialSnapshots: undefined }), { fragment: true });
 const targets = new Set<string>();
 function addTarget(value: string) {
  if (targets.size >= 32) return;
  try {
   const url = new URL(value, site);
   if (url.protocol !== 'https:' || url.origin === site || url.username || url.password) return;
   url.hash = '';
   targets.add(url.href);
  } catch { /* A malformed relationship or link is not a delivery target. */ }
 }
 const warning = aiWarning(renderContentSync(post.content, post.contentFormat), post.properties?.['ai-attribution']);
 const text = readableText(tree, { bullet: post.contentFormat === 'html' ? undefined : typedBullet(post.content), onLink: addTarget });
 const photos = copyPhotos(post, site);
 const thread = storedThread(post.properties);
 const threads = storedNetworkThreads(post.properties);
 const warnings = storedWarnings(post.properties);
 if (post.inReplyTo) addTarget(post.inReplyTo);
 if (post.bookmarkOf) addTarget(post.bookmarkOf);
 return {
  url: new URL(getPostPermalink(post), site).href,
  revision: await publicationRevision(post), targets: [...targets], text,
  title: post.title, published: post.date, sourcePath: post.filePath,
  ...(photos.length ? { photos } : {}),
  ...(warning ? { warning } : {}),
  ...(Object.keys(warnings).length ? { warnings } : {}),
  ...(thread ? { thread } : {}),
  ...(Object.keys(threads).length ? { threads } : {}),
  ...(post.previousUrls?.length ? { previousUrls: post.previousUrls.map(path => new URL(path, site).href) } : {}),
  // Imported activities may carry historical destination metadata. Never let a
  // polling import or later snapshot refresh trigger another automatic POSSE send.
  syndicateTo: post.properties?.['pesos-source']?.length ? [] : [...new Set(post.syndicationTargets ?? [])]
 };
}

export async function createPublicationManifest(posts: Post[], origin = CANONICAL): Promise<{ version: 1; publications: Publication[] }> {
 const visible = posts.filter(post => !post.draft && isPublicPost(post) && Number.isFinite(Date.parse(post.date)));
 return { version: 1, publications: await Promise.all(visible.map(post => publicationForPost(post, origin))) };
}
