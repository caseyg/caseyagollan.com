import { fromHtml } from 'hast-util-from-html';
import { defaultSchema, sanitize } from 'hast-util-sanitize';
import { toHtml } from 'hast-util-to-html';
import type { Element, Root } from 'hast';

/** What a YouTube or Vimeo player with a timeline may do; no other `allow` is kept. */
export const PLAYER_ALLOW = 'autoplay; fullscreen; picture-in-picture';

const schema = {
 ...defaultSchema,
 tagNames: [...(defaultSchema.tagNames ?? []).filter((tag) => tag !== 'input'), 'article', 'section', 'header', 'footer', 'figure', 'figcaption', 'details', 'summary', 'time', 'data', 'cite', 'mark', 'video', 'audio', 'source', 'iframe', 'ai'],
 strip: [...(defaultSchema.strip ?? []), 'script', 'style', 'svg', 'math', 'template', 'form', 'object', 'embed'],
 attributes: {
  ...defaultSchema.attributes,
  '*': [...(defaultSchema.attributes?.['*'] ?? []), 'className'],
  a: [...(defaultSchema.attributes?.a ?? []).filter(attribute => !(Array.isArray(attribute) && attribute[0] === 'className')), 'className', 'rel'],
  // Lists keep any class, not only task-list ones, so microformats such as p-ingredient survive.
  ...Object.fromEntries(['ul', 'ol', 'li'].map(tag => [tag, [...(defaultSchema.attributes?.[tag] ?? []).filter(attribute => !(Array.isArray(attribute) && attribute[0] === 'className')), 'className']])),
  // Text an AI wrote, optionally which one, and whether a person read it (W3C AI Content Disclosure).
  ai: ['by', ['ai-disclosure', 'ai-assisted', 'ai-autonomous'] as [string, ...string[]]],
  time: ['dateTime', 'className'],
  data: ['value', 'className'],
  video: ['src', 'poster', 'controls', 'preload', 'width', 'height', 'autoPlay', 'loop', 'muted', 'playsInline', 'ariaLabel'],
  audio: ['src', 'controls', 'preload'],
  // The room kept for a video's timeline, naming its Timelens files.
  span: [...(defaultSchema.attributes?.span ?? []), ['dataTimelens', /^[a-f0-9]{16}$/] as [string, RegExp]],
  source: ['src', 'type'],
  iframe: ['src', 'title', 'width', 'height', 'allowFullScreen', 'loading', ['allow', PLAYER_ALLOW] as [string, string]]
 },
 protocols: { ...defaultSchema.protocols, href: ['http', 'https', 'mailto', 'tel'], src: ['http', 'https'], poster: ['http', 'https'] }
};

function trustedFrame(src: unknown): boolean {
 if (typeof src !== 'string') return false;
 try {
  const url = new URL(src);
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return false;
  return ((url.hostname === 'www.youtube.com' || url.hostname === 'www.youtube-nocookie.com') && /^\/embed\/[\w-]{11}$/.test(url.pathname)) ||
   (url.hostname === 'player.vimeo.com' && /^\/video\/\d+$/.test(url.pathname));
 } catch { return false; }
}

// Keep the sanitizer's DOM-clobber protection stable across input/render passes.
function normalizeClobberPrefixes(node: Root | Element): void {
 if (node.type === 'element') {
  for (const key of defaultSchema.clobber ?? []) {
   const value = node.properties[key];
   const normalize = (item: string) => item.replace(/^(?:user-content-)+/, '');
   if (typeof value === 'string') node.properties[key] = normalize(value);
   else if (Array.isArray(value)) node.properties[key] = value.map((item) => typeof item === 'string' ? normalize(item) : item);
  }
 }
 for (const child of node.children) if (child.type === 'element') normalizeClobberPrefixes(child);
}

/** A YouTube or Vimeo player pasted in as older posts have it, `http://` or `//`, gets its `https://` address, the only one browsers and `trustedFrame` take. */
function secureFrame(src: unknown): unknown {
 return typeof src === 'string' ? src.replace(/^(?:http:)?\/\/(?:www\.)?(?=(?:youtube(?:-nocookie)?\.com|player\.vimeo\.com)\/)/i, (start) => 'https://' + (/www\.$/i.test(start) ? 'www.' : '')) : src;
}

function restrictFrames(node: Root | Element): void {
 for (const child of node.children) if (child.type === 'element' && child.tagName === 'iframe') child.properties.src = secureFrame(child.properties.src) as string;
 node.children = node.children.filter((child) => child.type !== 'element' || child.tagName !== 'iframe' || trustedFrame(child.properties.src));
 for (const child of node.children) {
  if (child.type === 'element') restrictFrames(child);
 }
}

/** Parse as browser HTML, allowlist markup and protocols, then serialize a safe fragment.
 * Shared by publishing input validation and every HTML render boundary. No DOM or Node APIs.
 */
// The function is pure, and prerendering sanitizes the same post body on every feed page that shows it.
const sanitized = new Map<string, string>();
const SANITIZE_CACHE_LIMIT = 2000;
export function sanitizePublishingHtml(html: string): string {
 const cached = sanitized.get(html);
 if (cached !== undefined) return cached;
 const result = sanitizeUncached(html);
 if (sanitized.size >= SANITIZE_CACHE_LIMIT) sanitized.clear();
 sanitized.set(html, result);
 return result;
}
function sanitizeUncached(html: string): string {
 const parsed = fromHtml(html, { fragment: true });
 normalizeClobberPrefixes(parsed);
 const tree = sanitize(parsed, schema);
 if (tree.type === 'root' || tree.type === 'element') restrictFrames(tree);
 return toHtml(tree);
}
