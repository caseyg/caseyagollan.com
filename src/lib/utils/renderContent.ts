import { marked } from 'marked';
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import type { Element, Root, RootContent } from 'hast';
import { PLAYER_ALLOW, sanitizePublishingHtml } from './sanitizeHtml';
import { discloseAi } from '../authorship';
import { captionMarkdown } from '../caption-markdown';
import { embeddedVideo, playerAddress } from '../embedded-video';
import { isVideoAddress } from '../markdown-figure';
import { SITE_FEEDS, SITE_URL } from '$lib/feeds';

// Configure Markdown formatting; the final HTML is sanitized below.
marked.setOptions({
	gfm: true,
	breaks: true
});

// Recognize full social handles before GFM treats their suffix as an email address.
// Leave them as text until the parsed-tree pass can respect link/code boundaries.
marked.use({ extensions: [{
 name: 'socialHandle', level: 'inline',
 start: (source: string) => source.indexOf('@'),
 tokenizer(source: string) {
  const match = /^@(?:[a-zA-Z0-9_]+@[a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,}|[a-zA-Z0-9][a-zA-Z0-9.-]*\.bsky\.social)/.exec(source);
  if (match) return { type: 'socialHandle', raw: match[0] };
 },
 renderer: (token) => escapeText(token.raw)
}] });

// oEmbed patterns for common providers
const OEMBED_PATTERNS: Array<{
	pattern: RegExp;
	getEmbed: (match: RegExpMatchArray) => string;
	/** Only a link on a line of its own embeds; in a sentence it stays a link. */
	block?: boolean;
}> = [
	// YouTube - various URL formats
	{
		pattern: /(?:https?:\/\/)?(?:www\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})(?:\S*)?/g,
		getEmbed: (match) => {
			const videoId = match[1];
			return `<div class="embed embed-video"><iframe src="https://www.youtube.com/embed/${videoId}" frameborder="0" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
		}
	},
	// The site's subscribe page on a line of its own: a sentence with every way to follow, which
	// Prose draws as the signup form and feed links (subscribeEmbeds). Feeds and email keep the sentence.
	{
		pattern: /^https:\/\/(?:www\.)?caseyagollan\.com\/subscribe\/?$/g,
		block: true,
		getEmbed: () => {
			const feeds = SITE_FEEDS.map((feed) => `<a href="${SITE_URL}${feed.path}">${feed.label}</a>`);
			const list = feeds.length > 1 ? `${feeds.slice(0, -1).join(', ')} or ${feeds.at(-1)}` : feeds.join('');
			return `<div class="embed embed-subscribe"><p><a href="${SITE_URL}/subscribe/">Get new posts by email</a>, or follow with ${list}.</p></div>`;
		}
	},
	// Vimeo
	{
		pattern: /(?:https?:\/\/)?(?:www\.)?vimeo\.com\/(\d+)(?:\S*)?/g,
		getEmbed: (match) => {
			const videoId = match[1];
			return `<div class="embed embed-video"><iframe src="https://player.vimeo.com/video/${videoId}" frameborder="0" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen loading="lazy"></iframe></div>`;
		}
	}
];

// Mastodon handle pattern: @user@instance.tld
const MASTODON_HANDLE_PATTERN = /(?<![a-zA-Z0-9])@([a-zA-Z0-9_]+)@([a-zA-Z0-9][a-zA-Z0-9.-]+\.[a-zA-Z]{2,})(?![^<]*>|[^<>]*<\/a>)/g;

// Bluesky handle pattern: @user.bsky.social or @handle.tld
const BLUESKY_HANDLE_PATTERN = /(?<![a-zA-Z0-9@])@([a-zA-Z0-9][a-zA-Z0-9.-]*\.bsky\.social)(?![^<]*>|[^<>]*<\/a>)/g;

/**
 * Process oEmbed URLs in content
 */
function processOembeds(content: string, inline = false): string {
	let result = content;

	for (const { pattern, getEmbed, block } of OEMBED_PATTERNS) {
		if (block && inline) continue;
		pattern.lastIndex = 0;
		result = result.replace(pattern, (fullMatch, ...groups) => {
			// Check if this URL is already inside a link or other HTML
			const beforeMatch = result.substring(0, result.indexOf(fullMatch));
			const inTag = /<[^>]*$/.test(beforeMatch);
			if (inTag) return fullMatch;

			return getEmbed([fullMatch, ...groups] as RegExpMatchArray);
		});
	}

	return result;
}

/**
 * Auto-link Mastodon handles (@user@instance.tld → https://instance.tld/@user)
 */
function autoLinkMastodonHandles(content: string): string {
	return content.replace(MASTODON_HANDLE_PATTERN, (_match, user, instance) => {
		const url = `https://${instance}/@${user}`;
		return `<a href="${url}" target="_blank" rel="noopener">@${user}@${instance}</a>`;
	});
}

/**
 * Auto-link Bluesky handles (@user.bsky.social → https://bsky.app/profile/user.bsky.social)
 */
function autoLinkBlueskyHandles(content: string): string {
	return content.replace(BLUESKY_HANDLE_PATTERN, (_match, handle) => {
		const url = `https://bsky.app/profile/${handle}`;
		return `<a href="${url}" target="_blank" rel="noopener">@${handle}</a>`;
	});
}

/** Enhance parsed text without modifying Markdown destinations, HTML attributes, or code. */
function enhanceMarkdown(node: Root | Element): void {
 if (node.type === 'element' && ['a', 'code', 'pre', 'script', 'style', 'iframe'].includes(node.tagName)) return;
 node.children = node.children.flatMap((child): RootContent[] => {
  if (child.type === 'element') {
   // A Markdown image of a video file (or a figure's) plays in place.
   if (child.tagName === 'img' && isVideoAddress(String(child.properties.src ?? ''))) return [videoFor(child)];
   // An embed on a line of its own takes the paragraph's place rather than sitting inside it.
   const only = child.tagName === 'p' && child.children.length === 1 ? child.children[0] : undefined;
   if (only?.type === 'element' && only.tagName === 'a') {
    const embedded = embedLink(only, false);
    if (embedded) return embedded;
   }
   // Marked autolinks bare URLs. Embed those while preserving descriptive link labels.
   if (child.tagName === 'a') {
    const embedded = embedLink(child);
    if (embedded) return embedded;
   }
   // A caption is HTML inside the Markdown, where Markdown isn't read: its links and emphasis are read here.
   if (child.tagName === 'figcaption') child.children = fromHtml(captionMarkdown(toHtml(child.children)), { fragment: true }).children as Element['children'];
   enhanceMarkdown(child);
  } else if (child.type === 'text') {
   const escaped = escapeText(child.value);
   const linked = autoLinkBlueskyHandles(autoLinkMastodonHandles(escaped));
   if (linked !== escaped) return fromHtml(linked, { fragment: true }).children;
  }
  return [child];
 });
}

/** The player for a video written as an image: its alt text names it. */
function videoFor(image: Element): Element {
 const alt = String(image.properties.alt ?? '').trim();
 return { type: 'element', tagName: 'video', properties: { src: image.properties.src, controls: true, preload: 'metadata', playsInline: true, ...(alt ? { ariaLabel: alt } : {}) }, children: [] };
}

/** The embed for a bare autolinked URL, or nothing for a link with its own label. */
function embedLink(link: Element, inline = true): RootContent[] | undefined {
 const [text] = link.children;
 if (link.children.length !== 1 || text.type !== 'text' || text.value !== link.properties.href) return undefined;
 const embedded = processOembeds(text.value, inline);
 return embedded === text.value ? undefined : fromHtml(embedded, { fragment: true }).children;
}

function escapeText(value: string): string {
 return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

/** Autolink original text segments, never interpreting escaped HTML as markup. */
function renderPlainText(content: string): string {
 let html = '';
 let offset = 0;
 for (const match of content.matchAll(/https?:\/\/[^\s<>"']+/g)) {
  const index = match.index!;
  html += escapeText(content.slice(offset, index));
  let url = match[0].replace(/[.,!?;:]+$/, '');
  // A closing bracket belongs to the URL only when balanced within it.
  while (/[)\]}]$/.test(url)) {
   const close = url.at(-1)!;
   const open = close === ')' ? '(' : close === ']' ? '[' : '{';
   if (url.split(close).length <= url.split(open).length) break;
   url = url.slice(0, -1).replace(/[.,!?;:]+$/, '');
  }
  let valid = false;
  try { const parsed = new URL(url); valid = (parsed.protocol === 'http:' || parsed.protocol === 'https:') && !!parsed.hostname; } catch { /* Leave malformed URLs literal. */ }
  html += valid ? `<a href="${escapeText(url)}">${escapeText(url)}</a>${escapeText(match[0].slice(url.length))}` : escapeText(match[0]);
  offset = index + match[0].length;
 }
 html += escapeText(content.slice(offset));
 return sanitizePublishingHtml(html.replace(/\r?\n/g, '<br>'));
}

/**
 * Render content with markdown, auto-linking, and oEmbed support
 *
 * @param content - Raw content string (may contain markdown, URLs, etc.)
 * @returns HTML string ready for rendering with {@html}
 */
export function renderContent(content: string, format: 'text' | 'html' | 'markdown' = 'markdown', disclosure?: 'ai-assisted' | 'ai-autonomous', sizes?: MediaSizes): string {
	if (!content) return '';
	// Each run an AI wrote says so in the W3C report's attributes; `disclosure` is the post's own, for runs that state none.
	if (format === 'html') {
		const html = sanitizePublishingHtml(content);
		return discloseAi(sizes && Object.keys(sizes).length ? sizeMediaHtml(html, sizes) : html, disclosure);
	}
	if (format === 'text') return renderPlainText(content);

	// Parse Markdown first so explicit links, images, and code keep their structure.
 const tree = fromHtml(marked.parse(content, { async: false }) as string, { fragment: true });
 enhanceMarkdown(tree);
 if (sizes) sizeMedia(tree, sizes);
 const html = toHtml(tree);

	return discloseAi(sanitizePublishingHtml(html), disclosure);
}

/**
 * Render content synchronously (for use in components)
 */
export function renderContentSync(content: string, format: 'text' | 'html' | 'markdown' = 'markdown', disclosure?: 'ai-assisted' | 'ai-autonomous', sizes?: MediaSizes): string {
	return renderContent(content, format, disclosure, sizes);
}

/** Pictures' and videos' sizes in pixels, by address (a post's `imageSizes`). */
export type MediaSizes = Record<string, { width?: number; height?: number; timeline?: string; copy?: string; title?: string }>;

/**
 * Gives each picture and video whose size is known its width and height, so the page keeps their
 * room while they load instead of the words below jumping down when they arrive. A video with a
 * Timelens timeline gets the room for it right after, where Prose draws it. A YouTube or Vimeo
 * player whose video the site keeps a copy of (`copy`) becomes the site's own player.
 */
function sizeMedia(node: Root | Element, sizes: MediaSizes): void {
 for (const child of node.children) {
  if (child.type !== 'element') continue;
  if ((child.tagName === 'img' || child.tagName === 'video') && child.properties.width == null && child.properties.height == null) {
   const size = sizes[String(child.properties.src ?? '')];
   if (size?.width && size.height) Object.assign(child.properties, { width: size.width, height: size.height });
  }
  sizeMedia(child, sizes);
 }
 node.children = node.children.map((child) => (child.type === 'element' ? (ownPlayer(child, sizes) ?? child) : child)) as typeof node.children;
 // A framed player's timeline goes after its frame.
 const framed = node.type === 'element' && isEmbedFrame(node);
 node.children = node.children.flatMap((child): RootContent[] => {
  // The frame that holds an outside player to 16:9 isn't for a video that has its own shape.
  if (child.type === 'element' && isEmbedFrame(child) && child.children.some((inner) => inner.type === 'element' && inner.tagName === 'video')) return child.children;
  const timeline = child.type !== 'element' ? undefined : child.tagName === 'video' ? (sizes[String(child.properties.src ?? '')] ?? copyOf(child, sizes))?.timeline : framed ? undefined : playerTimeline(child, sizes);
  return timeline ? [child as RootContent, { type: 'element', tagName: 'span', properties: { className: ['timelens-room'], dataTimelens: timeline }, children: [] }] : [child as RootContent];
 }) as typeof node.children;
}

const isEmbedFrame = (node: Element) => node.tagName === 'div' && [node.properties.className].flat().includes('embed-video');

/** What is known of the video a player holds, when the site keeps a copy: by the copy's own address. */
function copyOf(video: Element, sizes: MediaSizes): MediaSizes[string] | undefined {
 return Object.values(sizes).find((size) => size.copy && size.copy === video.properties.src);
}

/** The timeline for a YouTube or Vimeo player, or for the frame around one. The player is readied to be followed and moved (`EmbedPlayer`). */
function playerTimeline(element: Element, sizes: MediaSizes): string | undefined {
 const player = isEmbedFrame(element) ? element.children.find((inner): inner is Element => inner.type === 'element' && inner.tagName === 'iframe') : element;
 const video = player?.tagName === 'iframe' ? embeddedVideo(String(player.properties.src ?? '')) : undefined;
 const timeline = video && sizes[playerAddress(video)]?.timeline;
 if (!player || !timeline) return undefined;
 // Vimeo's player listens as it is; YouTube's has to be told to. Either starts at a pressed moment only where it may autoplay.
 if (video.site === 'youtube') {
  const src = new URL(String(player.properties.src));
  src.searchParams.set('enablejsapi', '1');
  player.properties.src = src.href;
 }
 player.properties.allow = PLAYER_ALLOW;
 return timeline;
}

/** The site's own player in place of a YouTube or Vimeo one, when it keeps a copy of the video. */
function ownPlayer(frame: Element, sizes: MediaSizes): Element | undefined {
 const video = frame.tagName === 'iframe' ? embeddedVideo(String(frame.properties.src ?? '')) : undefined;
 const known = video && sizes[playerAddress(video)];
 if (!known?.copy) return undefined;
 const { copy, title, width, height } = known;
 return { type: 'element', tagName: 'video', properties: { src: copy, controls: true, preload: 'metadata', playsInline: true, ...(title ? { ariaLabel: title } : {}), ...(width && height ? { width, height } : {}) }, children: [] };
}

function sizeMediaHtml(html: string, sizes: MediaSizes): string {
 const tree = fromHtml(html, { fragment: true });
 sizeMedia(tree, sizes);
 return toHtml(tree);
}
