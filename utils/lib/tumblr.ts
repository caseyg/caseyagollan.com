/**
 * Reading Casey's Tumblr archive (2008 to 2020) into site posts.
 *
 * Three sources, matched by Tumblr post id:
 * - the official Tumblr export: one HTML page per post (`html/<id>.html`) and a `media/` folder,
 *   the text and pictures of record;
 * - a 2017 copy of the blog: a Tumblr-to-Jekyll conversion (`_posts/tumblr/`) with the original
 *   address, slug and a dated time zone, and link posts' commentary the export dropped;
 * - five WordPress export files from that copy: the only real post type (`post_format`) and the
 *   only private and draft flags (`wp:status`).
 *
 * Pure functions only; utils/import-tumblr.ts reads the files and writes the posts.
 */
import { fromHtml } from 'hast-util-from-html';
import { toHtml } from 'hast-util-to-html';
import type { Element, ElementContent, Root, RootContent } from 'hast';
import { readableSlug, SLUG_PATTERN } from '../../src/lib/post-slug';
import { htmlToMarkdown } from '../../src/lib/utils/htmlToMarkdown';
import { sameRendering } from '../../src/lib/utils/sameRendering';

/** Posts Casey kept private or never published. Never imported, whatever any copy says (Casey, 2026-12-27). */
export const NEVER_IMPORT = new Set([
	'72656919', '153748282', '93715516268',
	'49478521072', '78104885403', '15479782432', '15277292076', '17217582748', '17212405467', '28838150002', '26746445555',
	'26544160190', '26544153238', '26510333614', '31283538037', '30027114235', '29927231747', '28999220734', '28997564863',
	'40108748636', '41381796646', '40739132648', '40593241019'
]);

/** The blog's own address, which old posts link to and the original addresses are recorded under. */
export const BLOG_HOST = 'notes.caseyagollan.com';
const OWN_HOSTS = new Set([BLOG_HOST, 'caseyagollan.tumblr.com', 'c--a-g.tumblr.com']);
export const ZONE = 'America/New_York';

// ---------------------------------------------------------------- WordPress export

export type WordPressFormat = 'image' | 'gallery' | 'quote' | 'video' | 'link' | 'audio' | 'standard';
export interface WordPressItem { id: string; status: string; format: WordPressFormat; permalink?: string; slug?: string; dateGmt?: string }

/** Items of a WordPress export, keyed by Tumblr id. Only the fields the import needs. */
export function parseWordPress(xml: string): Map<string, WordPressItem> {
	const items = new Map<string, WordPressItem>();
	for (const [, item] of xml.matchAll(/<item>([\s\S]*?)<\/item>/g)) {
		const meta = (key: string) => item.match(new RegExp(`<wp:meta_key>${key}</wp:meta_key>\\s*<wp:meta_value><!\\[CDATA\\[([\\s\\S]*?)\\]\\]></wp:meta_value>`))?.[1]?.trim();
		const id = meta('tumblr_[a-z0-9-]+_id');
		if (!id) continue;
		const format = item.match(/<category domain="post_format" nicename="post-format-([a-z]+)">/)?.[1] ?? 'standard';
		const permalink = meta('tumblr_[a-z0-9-]+_permalink');
		items.set(id, {
			id,
			status: item.match(/<wp:status>(?:<!\[CDATA\[)?([a-z]+)/)?.[1] ?? 'unknown',
			format: (['image', 'gallery', 'quote', 'video', 'link', 'audio'].includes(format) ? format : 'standard') as WordPressFormat,
			permalink,
			slug: permalink ? tumblrSlug(permalink) : undefined,
			dateGmt: item.match(/<wp:post_date_gmt>(?:<!\[CDATA\[)?([\d-]+ [\d:]+)/)?.[1]
		});
	}
	return items;
}

// ---------------------------------------------------------------- Jekyll copy

export interface JekyllPost { id: string; url: string; slug?: string; date: string; title?: string; body: string }

/** One Tumblr-to-Jekyll file: its front matter's tumblr_url and date, and its body. */
export function parseJekyll(text: string): JekyllPost | undefined {
	const match = text.match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/);
	if (!match) return;
	const [, head, body] = match;
	const url = head.match(/^tumblr_url:\s*(\S+)/m)?.[1];
	const id = url?.match(/\/post\/(\d+)/)?.[1];
	if (!url || !id) return;
	const date = head.match(/^date:\s*'?([^'\n]+)'?/m)?.[1]?.trim() ?? '';
	const title = head.match(/^title:\s*(.+)$/m)?.[1]?.trim();
	return { id, url, slug: tumblrSlug(url), date, title: title && !/^[|>]/.test(title) ? title.replace(/^'|'$/g, '') : undefined, body };
}

/** The readable slug in a Tumblr address, such as `a-project-to-digitally-catalog-the-13000-book`. */
export function tumblrSlug(url: string): string | undefined {
	const slug = url.match(/\/post\/\d+\/([^/?#]+)/)?.[1];
	return slug && SLUG_PATTERN.test(slug) ? slug.toLowerCase() : undefined;
}

// ---------------------------------------------------------------- official export page

export interface ExportPage {
	/** "April 26th, 2009 1:28pm", in the blog's own time zone. */
	timestamp: string;
	tags: string[];
	/** The post's own nodes, without the footer. */
	nodes: ElementContent[];
}

export function parseExportPage(html: string): ExportPage {
	const tree = fromHtml(html);
	const body = find(tree, node => node.tagName === 'body');
	const footer = body && find(body, node => node.properties?.id === 'footer');
	const timestamp = footer ? textOf(find(footer, node => node.properties?.id === 'timestamp') ?? footer).trim() : '';
	const tags = footer ? all(footer, node => classes(node).includes('tag')).map(node => textOf(node).trim()).filter(Boolean) : [];
	const nodes = (body?.children ?? []).filter(node => node !== footer && !(node.type === 'element' && node.properties?.id === 'timestamp')) as ElementContent[];
	return { timestamp, tags, nodes };
}

/** "December 26th, 2009 3:03am" in New York, as an ISO date with its offset. */
export function exportTimestamp(value: string): string | undefined {
	const match = value.trim().match(/^([A-Z][a-z]+) (\d+)(?:st|nd|rd|th), (\d{4}) (\d+):(\d\d)(am|pm)$/);
	if (!match) return;
	const [, monthName, day, year, hour, minute, half] = match;
	const month = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].indexOf(monthName) + 1;
	if (!month) return;
	const h = (Number(hour) % 12) + (half === 'pm' ? 12 : 0);
	return zoned(`${year}-${pad(month)}-${pad(Number(day))}T${pad(h)}:${minute}:00`);
}

/** A wall-clock time in New York, with the offset it had that day. */
export function zoned(local: string): string {
	const guess = new Date(`${local}Z`);
	const offset = offsetMinutes(guess);
	const utc = new Date(guess.getTime() - offset * 60_000);
	const real = offsetMinutes(utc);
	return `${local}${formatOffset(real)}`;
}

/** A UTC time ("2010-01-23 03:29:00") as New York local time with its offset. */
export function fromUtc(utc: string): string {
	const date = new Date(`${utc.replace(' ', 'T')}Z`);
	const offset = offsetMinutes(date);
	const local = new Date(date.getTime() + offset * 60_000).toISOString().slice(0, 19);
	return `${local}${formatOffset(offset)}`;
}

function offsetMinutes(date: Date): number {
	const parts = new Intl.DateTimeFormat('en-US', { timeZone: ZONE, timeZoneName: 'longOffset' }).formatToParts(date);
	const name = parts.find(part => part.type === 'timeZoneName')?.value ?? 'GMT-05:00';
	const match = name.match(/GMT([+-])(\d\d):(\d\d)/);
	return match ? (match[1] === '-' ? -1 : 1) * (Number(match[2]) * 60 + Number(match[3])) : 0;
}
function formatOffset(minutes: number): string {
	const sign = minutes < 0 ? '-' : '+';
	const abs = Math.abs(minutes);
	return `${sign}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`;
}
const pad = (value: number) => String(value).padStart(2, '0');

// ---------------------------------------------------------------- media

/** Media files of the export, by post id: `<id>.jpg`, or `<id>_0.jpg`, `<id>_1.jpg`… in order. */
export function indexMedia(names: string[]): Map<string, string[]> {
	const index = new Map<string, { name: string; n: number }[]>();
	for (const name of names) {
		const match = name.match(/^(\d+)(?:_(\d+))?\.?([a-z0-9]+)$/i);
		if (!match) continue;
		const list = index.get(match[1]) ?? [];
		list.push({ name, n: match[2] === undefined ? -1 : Number(match[2]) });
		index.set(match[1], list);
	}
	return new Map([...index].map(([id, list]) => [id, list.sort((a, b) => a.n - b.n).map(item => item.name)]));
}

// ---------------------------------------------------------------- conversion

export type Folder = 'photos' | 'quotations' | 'articles' | 'notes' | 'bookmarks' | 'videos' | 'audio';

export interface ImportedPost {
	id: string;
	folder: Folder;
	date: string;
	slug: string;
	/** Where it lived on Tumblr, kept in `syndication`. */
	original: string;
	title?: string;
	bookmarkOf?: string;
	tags: string[];
	/** Media file names in the export, in order, with alt text. */
	photos: { file: string; alt: string }[];
	video?: string;
	/** A YouTube or Vimeo address the post's video is embedded from, put before the body. */
	embed?: string;
	audio?: string;
	/** HTML body; media referenced as `media:<file>`, own links as `tumblr:<id>`. */
	html: string;
	/** A reblog: credits another blog with Tumblr's reblog link. */
	reblog: boolean;
	notes: string[];
}

export interface Sources { page: ExportPage; wordpress: WordPressItem; jekyll?: JekyllPost; media: string[] }

/** One exported post as a site post; `notes` says what was lost or patched. */
export function convertPost(id: string, { page, wordpress, jekyll, media }: Sources): ImportedPost {
	const notes: string[] = [];
	const nodes = page.nodes.filter(node => !(node.type === 'text' && !node.value.trim()));
	const caption = nodes.find(node => node.type === 'element' && classes(node).includes('caption')) as Element | undefined;
	const rest = nodes.filter(node => node !== caption);
	const captionHtml = caption ? cleanHtml(toHtml(caption.children)) : '';
	const date = jekyll?.date && /T.*[+-]\d\d:\d\d$/.test(jekyll.date) ? jekyll.date : wordpress.dateGmt ? fromUtc(wordpress.dateGmt) : exportTimestamp(page.timestamp) ?? '';
	if (!date) notes.push('no date');
	const reblog = /class="tumblr_blog"/.test(toHtml(page.nodes));
	let folder: Folder = 'notes';
	let title: string | undefined, bookmarkOf: string | undefined, video: string | undefined, audio: string | undefined, embed: string | undefined;
	let html = '';
	let photos: { file: string; alt: string }[] = [];

	switch (wordpress.format) {
		case 'image':
		case 'gallery': {
			folder = 'photos';
			// A photoset's per-picture captions sit in <p> before the post caption, wrapped in junk.
			const perPicture = rest.filter(node => node.type === 'element' && node.tagName === 'p' && !find(node, child => child.tagName === 'img')).map(node => textOf(node).replace(/^[\s'.;]+|[\s'.;]+$/g, '').trim());
			const files = media.filter(file => /\.(jpe?g|png|gif|webp|tiff?)$/i.test(file));
			photos = files.map((file, i) => ({ file, alt: perPicture[i] ?? '' }));
			if (!photos.length) notes.push('no picture file');
			html = captionHtml;
			break;
		}
		case 'quote': {
			folder = 'quotations';
			const quote = decodeEscaped(rest.map(node => (node.type === 'text' ? escapeText(node.value) : toHtml(node))).join('').trim());
			const source = decodeEscaped(captionHtml).replace(/^\s*(&mdash;|—)\s*/, '').trim();
			html = `<blockquote>${/^\s*</.test(quote) ? quote : `<p>${quote}</p>`}</blockquote>${source ? `<p>— ${source}</p>` : ''}`;
			break;
		}
		case 'link': {
			folder = 'bookmarks';
			const anchor = rest.find(node => node.type === 'element' && node.tagName === 'a') as Element | undefined;
			bookmarkOf = String(anchor?.properties?.href ?? '').trim() || undefined;
			try { if (bookmarkOf && !new URL(bookmarkOf).hostname) bookmarkOf = undefined; } catch { bookmarkOf = undefined; }
			title = anchor ? textOf(anchor).replace(/\s+/g, ' ').trim() || undefined : undefined;
			// The export drops the commentary under a link; the 2017 copy kept it.
			const commentary = jekyll ? jekyll.body.replace(/^\s*<a\b[^>]*>[\s\S]*?<\/a>\s*(<br\s*\/?>)?/i, '').trim() : '';
			html = commentary || captionHtml;
			if (!bookmarkOf) notes.push('link without address');
			break;
		}
		case 'video': {
			const file = media.find(name => /\.(mp4|mov|m4v)$/i.test(name));
			if (file) { folder = 'videos'; video = file; }
			// The 2017 copy kept some embeds the export lost, as an iframe at the start of the body.
			else embed = videoUrl(toHtml(rest)) ?? (jekyll ? videoUrl(jekyll.body.match(/^\s*<iframe[^>]*>/i)?.[0] ?? '') : undefined);
			if (!file && !embed) notes.push('video embed lost');
			html = captionHtml;
			break;
		}
		case 'audio': {
			const file = media.find(name => /\.(mp3|m4a|wav|ogg)$/i.test(name));
			if (file) { folder = 'audio'; audio = file; }
			else notes.push('audio file lost');
			html = captionHtml || (jekyll?.title ? `<p>${escapeText(jekyll.title)}</p>` : '');
			break;
		}
		default: {
			const heading = rest.find(node => node.type === 'element' && node.tagName === 'h1') as Element | undefined;
			title = heading ? textOf(heading).replace(/\s+/g, ' ').trim() || undefined : undefined;
			const body = rest.filter(node => node !== heading);
			html = cleanHtml(decodeEscaped(body.map(node => (node.type === 'text' ? escapeText(node.value) : toHtml(node))).join('')));
			if (captionHtml) html += captionHtml;
			folder = title ? 'articles' : 'notes';
		}
	}
	html = html.trim();
	if (!stripTags(html).trim() && !/<img\b/i.test(html) && !photos.length && !embed && jekyll?.body && wordpress.format !== 'audio') {
		html = cleanHtml(jekyll.body.replace(/<img\b[^>]*>(<br\s*\/?>)?/gi, ''));
		if (stripTags(html).trim()) notes.push('text from the 2017 copy');
	}
	html = html.replace(/(src|href)="(?:\.\.\/)*media\/([^"]+)"/g, (_, attr, file) => `${attr}="media:${file}"`);

	const slug = jekyll?.slug ?? wordpress.slug ?? (readableSlug(title, stripTags(html)) || id);
	const original = `http://${BLOG_HOST}/post/${id}${jekyll?.slug || wordpress.slug ? `/${jekyll?.slug ?? wordpress.slug}` : ''}`;
	return { id, folder, date, slug, original, title, bookmarkOf, tags: withSourceTag(page.tags), photos, video, audio, embed, html, reblog, notes };
}

/** The post's own tags, then `tumblr`, the tag every brought-in post carries for its source (never doubled). */
export function withSourceTag(tags: string[]): string[] {
	const seen = new Set<string>();
	// Characters that mean something in an address (`humor?`) would make a tag page nobody can reach.
	return [...tags.map(tag => tag.replace(/[?#/\\%]+/g, ' ').replace(/\s+/g, ' ').trim()).filter(Boolean), 'tumblr'].filter(tag => { const key = tag.toLowerCase(); if (seen.has(key)) return false; seen.add(key); return true; });
}

/** Old posts link to each other on the blog's addresses; those links go to the posts' new pages. */
export function ownPostId(href: string): string | undefined {
	try {
		const url = new URL(href.trim());
		return OWN_HOSTS.has(url.hostname) ? url.pathname.match(/^\/post\/(\d+)/)?.[1] : undefined;
	} catch { return undefined; }
}

/** A link to one of the old blog's own pages that isn't a post: its tag pages go to the site's tag
 * page for the same tag, its searches to the site's search, its front page to the site's. */
export function ownPageLink(href: string, tags: Set<string>): string | undefined {
	let url: URL;
	try { url = new URL(href.trim()); } catch { return undefined; }
	if (!OWN_HOSTS.has(url.hostname)) return undefined;
	const path = url.pathname.replace(/\/+$/, '');
	if (path === '') return '/';
	const read = (value: string) => { try { return decodeURIComponent(value.replace(/\+/g, ' ')); } catch { return value; } };
	const tagged = path.match(/^\/tagged\/([^/]+)/)?.[1];
	if (tagged) {
		const name = read(tagged).toLowerCase();
		const known = [name, name.replace(/_/g, ' '), name.replace(/[-_]/g, ' ')].find(one => tags.has(one));
		// A tag no imported post carries has no page; search for its words instead.
		return known ? `/tags/${encodeURIComponent(known)}/` : `/?q=${encodeURIComponent(name.replace(/[-_]/g, ' '))}`;
	}
	const search = path.match(/^\/search\/(.+)$/)?.[1];
	if (search) return `/?q=${encodeURIComponent(read(search))}`;
	return undefined;
}

/** A link whose address can't be read (Tumblr left some as just `http://`) stops the site's build:
 * such a link keeps its words and loses its address, and such a picture is dropped. */
export function dropBrokenLinks(html: string): string {
	const broken = (href: string) => {
		const value = href.replace(/&amp;/g, '&').trim();
		if (/^(mailto|tel):/i.test(value) || /^[/#?]/.test(value)) return false;
		// Anything else that isn't a web address (`”evil.com”`, `page.html`) pointed nowhere on Tumblr either.
		if (!/^https?:/i.test(value)) return true;
		try { return !new URL(value).hostname; } catch { return true; }
	};
	// The site's sanitizer renames every id to `user-content-<id>` (and leaves links alone), so a
	// link to a place in the post (a footnote) has to name the new id; one to a place that isn't there goes.
	const ids = new Set([...html.matchAll(/\b(?:id|name)="([^"]+)"/gi)].map(m => m[1]));
	html = html.replace(/<a\b([^>]*?)\bhref="#([^"]*)"([^>]*)>([\s\S]*?)<\/a>/gi, (whole, before, target, after, words) =>
		ids.has(target) ? `<a${before}href="#user-content-${target}"${after}>${words}</a>` : target ? words : whole);
	// An address may be in double or single quotes or none (Tumblr kept `href=”evil.com”` with curly quotes).
	const value = (...quoted: (string | undefined)[]) => quoted.find(one => one !== undefined) ?? '';
	return html
		.replace(/<a\b[^>]*?\bhref=(?:"([^"]*)"|'([^']*)'|([^\s>"']+))[^>]*>([\s\S]*?)<\/a>/gi, (whole, d, s1, u, words) => broken(value(d, s1, u)) ? words : whole)
		.replace(/<img\b[^>]*?\bsrc=(?:"([^"]*)"|'([^']*)'|([^\s>"']+))[^>]*>/gi, (whole, d, s1, u) => { const src = value(d, s1, u); return broken(src) || !src.trim() ? '' : whole; })
		.replace(/<img\b(?![^>]*\bsrc=)[^>]*>/gi, '');
}

/** The body as Markdown where it renders the same, else as HTML. */
export function bodyFormat(html: string): { format: 'markdown' | 'html'; content: string } {
	if (!html.trim()) return { format: 'markdown', content: '' };
	const markdown = htmlToMarkdown(html);
	return markdown !== undefined && sameRendering(html, markdown) === true ? { format: 'markdown', content: markdown } : { format: 'html', content: html };
}

/** A YouTube or Vimeo address for an embed (iframe, or old Flash object/embed), as the site embeds it. */
export function videoUrl(html: string): string | undefined {
	const youtube = html.match(/youtube(?:-nocookie)?\.com\/(?:embed\/|v\/|watch\?v=)([\w-]{11})/)?.[1];
	if (youtube) return `https://www.youtube.com/watch?v=${youtube}`;
	const vimeo = html.match(/(?:player\.vimeo\.com\/video\/|vimeo\.com\/moogaloop\.swf\?clip_id=|vimeo\.com\/)(\d+)/)?.[1];
	if (vimeo) return `https://vimeo.com/${vimeo}`;
	const iframe = html.match(/<iframe[^>]+src="([^"]+)"/)?.[1];
	return iframe && /^https?:/.test(iframe) ? iframe.replace(/&amp;/g, '&') : undefined;
}

/** The player address for an embed address, for a body kept as HTML (where a bare address isn't turned into a player). */
export function playerUrl(url: string): string {
	const youtube = url.match(/youtube\.com\/watch\?v=([\w-]{11})/)?.[1];
	if (youtube) return `https://www.youtube-nocookie.com/embed/${youtube}`;
	const vimeo = url.match(/^https:\/\/vimeo\.com\/(\d+)$/)?.[1];
	return vimeo ? `https://player.vimeo.com/video/${vimeo}` : url;
}

/** Quotes in the export are sometimes escaped twice: `&lt;p&gt;` where markup should be, `&amp;ldquo;` for a mark. */
export function decodeEscaped(html: string): string {
	html = html.replace(/&#(?:x26|38);/gi, '&amp;').replace(/&amp;(#\d+|#x[\da-f]+|[a-z][a-z\d]*);/gi, '&$1;').replace(/&#(?:x3C|60);/gi, '&lt;').replace(/&#(?:x3E|62);/gi, '&gt;');
	if (!/&lt;\/?(p|a|ol|ul|li|em|strong|blockquote|br|i|b|acronym|abbr)\b/i.test(html)) return html;
	return html.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#0?39;/g, "'").replace(/&amp;/g, '&');
}

/** Tumblr's stray characters around embeds (`';`) and empty paragraphs. */
function cleanHtml(html: string): string {
	return html.replace(/(<\/(?:embed|object|p)>)\s*';?/g, '$1').replace(/<p>\s*<\/p>/g, '').trim();
}

function stripTags(html: string): string { return html.replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' '); }
function escapeText(text: string): string { return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }

// ---------------------------------------------------------------- hast helpers

function classes(node: RootContent | ElementContent | Root): string[] {
	if (node.type !== 'element') return [];
	const value = node.properties?.className;
	return Array.isArray(value) ? value.map(String) : typeof value === 'string' ? String(value).split(/\s+/) : [];
}
function find(node: Root | Element, test: (node: Element) => boolean): Element | undefined {
	for (const child of node.children) {
		if (child.type !== 'element') continue;
		if (test(child)) return child;
		const found = find(child, test);
		if (found) return found;
	}
}
function all(node: Root | Element, test: (node: Element) => boolean, out: Element[] = []): Element[] {
	for (const child of node.children) if (child.type === 'element') { if (test(child)) out.push(child); else all(child, test, out); }
	return out;
}
function textOf(node: Root | Element | ElementContent): string {
	if (node.type === 'text') return node.value;
	if ('children' in node) return node.children.map(child => textOf(child as ElementContent)).join('');
	return '';
}
