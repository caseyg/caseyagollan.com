import { withoutSourceTags } from '../../source-tag';
import { aiWarning } from '../../authorship';
import { renderPostDetails } from '../../utils/post-details';
import { fromHtml } from 'hast-util-from-html';
import type { Post } from '../../posts-types';
import { getPostPermalink } from '../../posts-types';
import { renderContentSync } from '../../utils/renderContent';
import { isPublicPost } from '../parse-post';
import { readableText, typedBullet } from './readable-text';
import { storedCopyPhotos, storedNetworkPhotoPosts, storedNetworkThreads, storedPhotoPosts, storedThread, storedWarnings } from './syndication-thread';
import { altInText, articleLead } from '../../post-lead';
import { atprotoEventUri, clampGraphemes, isBookmarkRecord, isEventRecord, isRsvpRecord, isStandardDocument, recordKey, RSVP_STATUS } from '../../atproto';
import { place, safeHref, type Place } from '../../post-facts';

/** What a Standard.site document record says about an article (see `atproto-records.ts`). */
export interface StandardDocument {
 rkey: string;
 /** The page's path, joined to the publication URL. */
 path: string;
 title: string;
 description?: string;
 tags?: string[];
 publishedAt: string;
 updatedAt?: string;
 /** The article's Bluesky post, once it has one, so readers can find the conversation. */
 bskyPost?: string;
 /** The article's words with no marks at all, for search and reading time (`textContent`). */
 textContent?: string;
 /** The article as written, links made absolute, for readers that render Markdown (`content`, as `at.markpub.markdown`). */
 markdown?: string;
 /** The article's main picture (`featured`, else its first photo), uploaded as `coverImage`. */
 cover?: { url: string; alt?: string };
}
/** What a `community.lexicon.bookmarks.bookmark` record says about a bookmark post. */
export interface BookmarkRecord {
 rkey: string;
 subject: string;
 createdAt: string;
 tags?: string[];
}
/** What a `community.lexicon.calendar.event` record says about an event post. */
export interface EventRecord {
 rkey: string;
 name: string;
 description?: string;
 createdAt: string;
 startsAt?: string;
 endsAt?: string;
 mode?: string;
 status?: string;
 /** `community.lexicon.location.*` objects and `#uri` entries, each with its `$type`. */
 locations?: Record<string, unknown>[];
 uris: { uri: string; name?: string }[];
}
/** What a `community.lexicon.calendar.rsvp` record says about an RSVP post. */
export interface RsvpRecord {
 rkey: string;
 /** The event answered: the page it was posted about, and its AT-URI when the event is a record. */
 event: string;
 eventUri?: string;
 status: string;
 createdAt: string;
}

export interface Publication {
 url: string;
 revision: string;
 /** The revision with its media's measured sizes in it, as every one was written on December 27, 2026. A post last seen under this one hasn't changed. */
 sizedRevision?: string;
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
 /** Articles only: the post's Standard.site document. */
 document?: StandardDocument;
 /** Bookmarks only: the post's AT Protocol bookmark record. */
 bookmark?: BookmarkRecord;
 /** Events only: the post's AT Protocol calendar event. */
 event?: EventRecord;
 /** RSVPs only: the post's AT Protocol RSVP. */
 rsvp?: RsvpRecord;
}
const CANONICAL = 'https://caseyagollan.com';

/**
 * A content revision excludes delivery bookkeeping so recording a result is not a new send, and an
 * import's source tag so tagging one isn't either. Nor are the sizes of pictures and videos: the build
 * measures them, so they are not in the post's file, and a picture that didn't answer one build would
 * look like an edit. (`sized` puts them back, for `sizedRevision`.)
 */
export async function publicationRevision(post: Post, sized = false): Promise<string> {
 const media = (items: Post['photo'] = []) => sized ? items : items.map(({ width: _width, height: _height, ...item }) => item);
 const structured = Object.fromEntries(['like-of', 'repost-of', 'rsvp', 'location', 'start', 'end', 'slides', 'slides-embed', 'video-link', 'video-embed', 'conference', 'item', 'rating', 'best', 'worst', 'itinerary', 'ate', 'drank', 'checkin', 'read-of', 'read-status', 'watch-of', 'listen-of', 'play-of', 'jam-of', 'children', 'exercise', 'ingredient', 'yield', 'duration', 'audio', 'street-address', 'locality', 'region', 'country-name', 'url', 'note'].filter(key => post.properties?.[key] !== undefined).map(key => [key, post.properties![key]]));
 const state = JSON.stringify({
  ...(Object.keys(structured).length ? { structured } : {}),
  ...(post.microformatType && post.microformatType !== 'h-entry' ? { microformatType: post.microformatType } : {}),
  ...(post.channel ? { channel: post.channel } : {}),
  slug: post.slug, type: post.type, date: post.date, title: post.title ?? null,
  html: renderContentSync(post.content, post.contentFormat), summary: post.summary ?? null,
  category: withoutSourceTags(post.category, post.properties?.['pesos-source']) ?? null, photo: media(post.photo), video: media(post.video),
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

const iso = (value?: string) => { const time = value ? Date.parse(value) : NaN; return Number.isFinite(time) ? new Date(time).toISOString() : undefined; };
const tagsOf = (post: Pick<Post, 'category'>) => [...new Set([post.category ?? []].flat().map(tag => String(tag).replace(/^#/, '').trim()).filter(Boolean))];
/** A description for cards: the summary, or the opening of the text cut at a word. */
function excerpt(text: string, limit = 300): string {
 const flat = text.replace(/\s+/g, ' ').trim();
 if (flat.length <= limit) return flat;
 const cut = flat.slice(0, limit); const space = cut.lastIndexOf(' ');
 return `${(space > limit / 2 ? cut.slice(0, space) : cut).replace(/[\s.,;:!?-]+$/, '')}…`;
}
/** Records past this size are refused by some PDSes; the Markdown is left out of an article that long. */
const MARKDOWN_LIMIT = 200_000;
/** A Markdown article's links and pictures with the site's own addresses written out, so they work off the site. */
const absoluteMarkdown = (markdown: string, site: string) => markdown
 .replace(/(\]\()(\/[^)\s]*)/g, (_, open: string, path: string) => open + new URL(path, site).href)
 .replace(/(\s(?:src|href)=["'])(\/[^"']*)/g, (_, open: string, path: string) => open + new URL(path, site).href);
export function standardDocument(post: Post, text: string, site = CANONICAL): StandardDocument | undefined {
 if (!isStandardDocument(post)) return;
 const tags = tagsOf(post).map(tag => clampGraphemes(tag, 128));
 const summary = post.summary?.trim() ? post.summary.replace(/\s+/g, ' ').trim() : text ? excerpt(text) : '';
 const description = summary ? clampGraphemes(summary, 3000) : '';
 const bskyPost = post.syndication?.find(url => url.startsWith('https://bsky.app/'));
 const updatedAt = iso(post.updated);
 const textContent = readableText(fromHtml(renderContentSync(post.content, post.contentFormat), { fragment: true }), { plain: true });
 const markdown = post.contentFormat !== 'html' && post.contentFormat !== 'text' && post.content.trim() && post.content.length <= MARKDOWN_LIMIT ? absoluteMarkdown(post.content.trim(), site) : '';
 const lead = articleLead(post).find(item => /^https:\/\//.test(item.url));
 return {
  rkey: recordKey(post), path: getPostPermalink(post), title: clampGraphemes(post.title!.trim(), 500), publishedAt: iso(post.date)!,
  ...(description ? { description } : {}), ...(tags.length ? { tags } : {}), ...(updatedAt ? { updatedAt } : {}), ...(bskyPost ? { bskyPost } : {}),
  ...(textContent ? { textContent } : {}), ...(markdown ? { markdown } : {}),
  ...(lead ? { cover: { url: lead.url, ...(lead.alt?.trim() ? { alt: lead.alt.trim() } : {}) } } : {})
 };
}
export function bookmarkRecord(post: Post): BookmarkRecord | undefined {
 if (!isBookmarkRecord(post)) return;
 const tags = tagsOf(post);
 return { rkey: recordKey(post), subject: new URL(post.bookmarkOf!).href, createdAt: iso(post.date)!, ...(tags.length ? { tags } : {}) };
}

/** A datetime the lexicon accepts: one that says its own offset. A date or a time with no zone is left out. */
const zoned = (value: unknown) => typeof value === 'string' && /(?:Z|[+-]\d{2}:?\d{2})$/.test(value.trim()) ? iso(value.trim()) : undefined;
/** A place as the lexicon's locations: an address with a country code, a coordinate, and its address. */
function locations(where: Place | undefined): Record<string, unknown>[] {
 if (!where) return [];
 const part = (key: string) => where.address.find(item => item.key === key)?.value;
 const found: Record<string, unknown>[] = [];
 const country = part('country-name');
 if (country && country.length >= 2 && country.length <= 10) found.push({ $type: 'community.lexicon.location.address', country, ...(where.name ? { name: where.name } : {}), ...(part('street-address') ? { street: part('street-address') } : {}), ...(part('locality') ? { locality: part('locality') } : {}), ...(part('region') ? { region: part('region') } : {}), ...(part('postal-code') ? { postalCode: part('postal-code') } : {}) });
 if (where.latitude && where.longitude) found.push({ $type: 'community.lexicon.location.geo', latitude: where.latitude, longitude: where.longitude, ...(where.name ? { name: where.name } : {}) });
 if (where.url) found.push({ $type: 'community.lexicon.calendar.event#uri', uri: where.url, ...(where.name ? { name: where.name } : {}) });
 return found;
}
export function eventRecord(post: Post, text: string, url: string): EventRecord | undefined {
 if (!isEventRecord(post)) return;
 const p = post.properties ?? {};
 const where = (p.location ?? []).map(place).find(Boolean);
 const found = locations(where);
 // A place with an address or a point is in person; with a link as well, it's both.
 const physical = !!where && (where.address.length > 0 || !!where.latitude);
 const mode = where?.url ? (physical ? 'hybrid' : 'virtual') : physical ? 'inperson' : undefined;
 const links = [['url', 'Event page'], ['slides', 'Slides'], ['video-link', 'Video']].flatMap(([key, name]) => (p[key] ?? []).map(safeHref).filter((link): link is string => !!link && link !== url).map(uri => ({ uri, name })));
 const startsAt = zoned(p.start?.[0]), endsAt = zoned(p.end?.[0]);
 const description = post.summary?.trim() ? post.summary.replace(/\s+/g, ' ').trim() : text.trim();
 return {
  rkey: recordKey(post), name: (post.title?.trim() || String(p.name?.[0] ?? '').trim()), createdAt: iso(post.date)!,
  ...(description ? { description } : {}), ...(startsAt ? { startsAt } : {}), ...(endsAt ? { endsAt } : {}),
  ...(mode ? { mode: `community.lexicon.calendar.event#${mode}` } : {}),
  // A post with a start is a set date; one without is still being planned.
  status: `community.lexicon.calendar.event#${startsAt ? 'scheduled' : 'planned'}`,
  ...(found.length ? { locations: found } : {}),
  uris: [{ uri: url, name: 'On caseyagollan.com' }, ...links]
 };
}
export function rsvpRecord(post: Post): RsvpRecord | undefined {
 if (!isRsvpRecord(post)) return;
 const event = String(post.inReplyTo ?? post.properties?.['in-reply-to']?.[0]);
 const eventUri = atprotoEventUri(event);
 return { rkey: recordKey(post), event, ...(eventUri ? { eventUri } : {}), status: RSVP_STATUS[String(post.properties!.rsvp![0])], createdAt: iso(post.date)! };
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
 const document = standardDocument(post, text, site);
 const bookmark = bookmarkRecord(post);
 const permalink = new URL(getPostPermalink(post), site).href;
 const event = eventRecord(post, text, permalink);
 const rsvp = rsvpRecord(post);
 if (post.inReplyTo) addTarget(post.inReplyTo);
 if (post.bookmarkOf) addTarget(post.bookmarkOf);
 const revision = await publicationRevision(post), sizedRevision = await publicationRevision(post, true);
 return {
  url: new URL(getPostPermalink(post), site).href,
  revision, ...(sizedRevision !== revision ? { sizedRevision } : {}), targets: [...targets], text,
  title: post.title, published: post.date, sourcePath: post.filePath,
  ...(photos.length ? { photos } : {}),
  ...(warning ? { warning } : {}),
  ...(Object.keys(warnings).length ? { warnings } : {}),
  ...(thread ? { thread } : {}),
  ...(Object.keys(threads).length ? { threads } : {}),
  ...(document ? { document } : {}),
  ...(bookmark ? { bookmark } : {}),
  ...(event ? { event } : {}),
  ...(rsvp ? { rsvp } : {}),
  ...(post.previousUrls?.length ? { previousUrls: post.previousUrls.map(path => new URL(path, site).href) } : {}),
  // Imported activities may carry historical destination metadata. Never let a
  // polling import or later snapshot refresh trigger another automatic POSSE send.
  syndicateTo: post.properties?.['pesos-source']?.length ? [] : [...new Set(post.syndicationTargets ?? [])]
 };
}

/** Posts brought in from an old archive (front matter `_pesosArchive: true`, read as `post.archive`)
 * are history, not news: they are left out of the publication manifest, so nothing is ever sent for
 * them (no Webmentions, no social copies, no AT Protocol records). The mark is per post, so a source
 * can backfill its past this way and still send what it imports later. */
export function isArchiveImport(post: Pick<Post, 'archive'>): boolean {
 return post.archive === true;
}

export async function createPublicationManifest(posts: Post[], origin = CANONICAL): Promise<{ version: 1; publications: Publication[] }> {
 const visible = posts.filter(post => !post.draft && isPublicPost(post) && !isArchiveImport(post) && Number.isFinite(Date.parse(post.date)));
 return { version: 1, publications: await Promise.all(visible.map(post => publicationForPost(post, origin))) };
}
