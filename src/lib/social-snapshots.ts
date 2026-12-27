import { renderSocialCardHeader, renderSocialCardFooter, type SocialCardSource } from './social-card';
import { sanitizePublishingHtml } from './utils/sanitizeHtml';

/** A saved link card: an article's title, description and (saved) image. */
export interface LinkPreview { url: string; title: string; description: string; site?: string; image?: string; /** The image's size in pixels, measured when the site is built. */ imageSize?: { width?: number; height?: number } }

export interface SocialSnapshot {
 version: 1;
 url: string;
 sourceUrl?: string;
 /** Canonical DID-based Bluesky identities, retained for index conversation grouping. */
 thread?: { post: string; root: string; parent?: string };
 platform: 'bluesky' | 'mastodon';
 author: { name: string; handle: string; url: string; avatar?: string };
 published: string;
 fetchedAt: string;
 html: string;
 warning?: string;
 preview?: LinkPreview;
 /** A saved MP4, its saved poster frame, or both. A poster alone (the video was too large to save) links to the original. */
 video?: { src?: string; poster?: string; alt: string; presentation?: 'gif'; /** Its size in pixels, measured when the site is built, as a picture's is. */ width?: number; height?: number; /** Names its Timelens files, found when the site is built. */ timeline?: string };
 images: { src: string; alt: string; width?: number; height?: number }[];
 quote?: SocialSnapshot;
 /** The address of a quoted post whose author asks that it not be shown outside its network: nothing of it is read or saved, only where it is. */
 quoteLink?: string;
}

const bluePost = (value: unknown): value is string => typeof value === 'string' && /^https:\/\/bsky\.app\/profile\/did:[^/?#]+\/post\/[a-zA-Z0-9]+$/.test(value);
const https = (v: unknown): v is string => {
 if (typeof v !== 'string') return false;
 try { const u = new URL(v); return u.protocol === 'https:' && !u.username && !u.password; } catch { return false; }
};
/** Only saved object paths are accepted; never hotlink original social media/CDNs. */
function savedMediaUrl(value: unknown, extensions: string): value is string {
 if (!https(value)) return false;
 const url = new URL(value);
 return !url.search && !url.hash && !url.port && new RegExp(`^/(?:publishing|media)/social/[a-f0-9]{64}\\.(?:${extensions})$`).test(url.pathname);
}
export function savedImageUrl(value: unknown): value is string { return savedMediaUrl(value,'png|jpg|gif|webp'); }
function savedVideoUrl(value: unknown): value is string { return savedMediaUrl(value,'mp4'); }
function validPreview(p: any): p is LinkPreview {
 return !!p && typeof p === 'object' && https(p.url) && typeof p.title === 'string' && typeof p.description === 'string' && (p.site === undefined || typeof p.site === 'string') && (p.image === undefined || savedImageUrl(p.image));
}
/** Link cards saved on the site's own posts (`_micropubLinkPreviews`). */
export function linkPreviews(value: unknown): LinkPreview[] {
 return Array.isArray(value) ? value.filter(validPreview).slice(0,4) : [];
}
export const MAX_QUOTE_DEPTH = 3;
export function socialSnapshots(value: unknown, depth = 0, seen = new Set<unknown>()): SocialSnapshot[] {
 if (!Array.isArray(value) || depth > MAX_QUOTE_DEPTH) return [];
 return value.filter((s): s is SocialSnapshot => !seen.has(s) && !!s && typeof s === 'object' && s.version === 1 && https(s.url) && (s.sourceUrl === undefined || https(s.sourceUrl)) && ['bluesky','mastodon'].includes(s.platform) &&
  s.author && typeof s.author.name === 'string' && typeof s.author.handle === 'string' && https(s.author.url) && typeof s.html === 'string' && (s.author.avatar === undefined || savedImageUrl(s.author.avatar)) &&
  (s.thread === undefined || (s.platform === 'bluesky' && bluePost(s.thread.post) && bluePost(s.thread.root) && (s.thread.parent === undefined || bluePost(s.thread.parent)))) &&
  typeof s.published === 'string' && Number.isFinite(Date.parse(s.published)) && typeof s.fetchedAt === 'string' &&
  (s.warning === undefined || typeof s.warning === 'string') && Array.isArray(s.images) && s.images.length <= 5 &&
  (s.preview === undefined || validPreview(s.preview)) &&
  (s.video === undefined || (!!s.video && typeof s.video === 'object' && (s.video.src !== undefined || s.video.poster !== undefined) && (s.video.src === undefined || savedVideoUrl(s.video.src)) && (s.video.poster === undefined || savedImageUrl(s.video.poster)) && typeof s.video.alt === 'string' && (s.video.presentation === undefined || s.video.presentation === 'gif'))) &&
  s.images.every((i: {src?: unknown; alt?: unknown}) => savedImageUrl(i?.src) && typeof i.alt === 'string') &&
  (s.quoteLink === undefined || (https(s.quoteLink) && s.quote === undefined)) &&
  (s.quote === undefined || socialSnapshots([s.quote],depth+1,new Set([...seen,s])).length === 1));
}
const escape = (s: string) => s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
/** The size as attributes, so the page keeps the room while the file loads. */
const sized = (size?: { width?: number; height?: number }) => (size?.width && size.height ? ` width="${Number(size.width)}" height="${Number(size.height)}"` : '');
export function renderLinkPreview(preview: LinkPreview): string {
 if (!validPreview(preview)) return '';
 return `<a class="social-link-preview" href="${escape(preview.url)}">${preview.image ? `<img src="${escape(preview.image)}" alt=""${sized(preview.imageSize)} loading="lazy">` : ''}<span class="social-link-preview-text"><span class="social-link-preview-site">${escape(preview.site || new URL(preview.url).hostname)}</span><strong>${escape(preview.title || preview.url)}</strong>${preview.description ? `<span class="social-link-preview-description">${escape(preview.description)}</span>` : ''}</span></a>`;
}
/** A quoted post that is not shown here, as a card that leads to it where it lives. */
export function renderQuoteLink(url: string, platform: SocialSnapshot['platform']): string {
 if (!https(url)) return '';
 return `<a class="social-link-preview social-quote-link" href="${escape(url)}"><span class="social-link-preview-text"><span class="social-link-preview-site">${escape(new URL(url).hostname)}</span><strong>Quoted post on ${platform === 'bluesky' ? 'Bluesky' : 'Mastodon'}</strong></span></a>`;
}
/** All remote markup is sanitized again at the render boundary. Media uses saved bytes only. */
export function renderSocialSnapshot(snapshot: SocialSnapshot, options: { omitSource?: boolean } = {}): string {
 const s = socialSnapshots([snapshot])[0];
 if (!s) return '';
 return `<blockquote class="social-snapshot">${renderSocialCardHeader(s.author, options.omitSource ? undefined : snapshotSource(s))}${snapshotBody(s)}${renderSocialCardFooter(s.published, s.url)}</blockquote>`;
}

/** A saved post's text and attachments without its author header or date footer, for thread views that show those themselves. */
export function renderSocialSnapshotBody(snapshot: SocialSnapshot): string {
 const s = socialSnapshots([snapshot])[0];
 return s ? snapshotBody(s) : '';
}

function snapshotBody(s: SocialSnapshot): string {
 const body = sanitizePublishingHtml(s.html).replace(/<(?:img|iframe|video|audio|source)\b[^>]*>(?:<\/(?:iframe|video|audio)>)?/gi,'');
 const images = s.images.map(i=>`<a class="social-image-link" href="${escape(i.src)}"><img class="social-attachment" src="${escape(i.src)}" alt="${escape(i.alt)}"${sized(i)} loading="lazy"></a>`).join('');
 const gallery = images ? `<div class="social-images social-images-${s.images.length}">${images}</div>` : '';
 const video = s.video ? renderVideo(s) : '';
 const card = s.preview ? renderLinkPreview(s.preview) : '';
 const quote = s.quote ? `<div class="social-quoted-post">${renderSocialSnapshot(s.quote)}</div>` : s.quoteLink ? renderQuoteLink(s.quoteLink,s.platform) : '';
 const content = `<div class="social-post-content">${body}</div>${gallery}${video}${card}${quote}`;
 return s.warning ? `<details><summary>${escape(s.warning)}</summary>${content}</details>` : content;
}

function renderVideo(s: SocialSnapshot): string {
 const v = s.video!;
 const poster = v.poster ? ` poster="${escape(v.poster)}"` : '';
 if (v.src) return `<video class="social-attachment social-video" src="${escape(v.src)}"${poster}${sized(v)} aria-label="${escape(v.alt)}" controls playsinline preload="metadata"${v.presentation === 'gif' ? ' autoplay loop muted' : ''}></video>${v.timeline ? `<span class="timelens-room" data-timelens="${escape(v.timeline)}"></span>` : ''}`;
 const where = s.platform === 'bluesky' ? 'Bluesky' : 'Mastodon';
 return `<a class="social-video social-video-link" href="${escape(s.sourceUrl ?? s.url)}"><img class="social-attachment" src="${escape(v.poster!)}" alt="${escape(v.alt)}"${sized(v)} loading="lazy"><span class="social-video-play">▶ Watch on ${where}</span></a>`;
}

/** Where a saved post lives on its network, as a source link. */
export function socialSnapshotSource(s: SocialSnapshot): SocialCardSource { return snapshotSource(s); }

function snapshotSource(s: SocialSnapshot): SocialCardSource {
 return s.platform === 'bluesky' ? { url: s.sourceUrl ?? s.url, label: '🦋', title: 'View on Bluesky' } : { url: s.sourceUrl ?? s.url, label: '🐘', title: 'View on Mastodon' };
}

/** Flatten for search facets while preserving one site entry for the outer action. */
export function flattenSocialSnapshots(values: SocialSnapshot[]): SocialSnapshot[] {
 const result:SocialSnapshot[]=[];const seen=new Set<SocialSnapshot>();
 const visit=(s:SocialSnapshot,depth:number)=>{if(!s||seen.has(s)||depth>MAX_QUOTE_DEPTH)return;seen.add(s);result.push(s);if(s.quote)visit(s.quote,depth+1);};
 for(const value of values)visit(value,0);return result;
}
