import type { MediaItem, Post } from './posts-types';

const SITE = /^https?:\/\/(?:www\.)?caseyagollan\.com(?=\/)/;
/** Whether two picture addresses are the same picture, however the site's own are written. */
export const sameImage = (a: string | undefined, b: string | undefined) => !!a && !!b && a.trim().replace(SITE, '') === b.trim().replace(SITE, '');

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const decode = (value: string) => value.replace(/&(quot|amp|lt|gt|#39);/g, (_, name: string) => ({ quot: '"', amp: '&', lt: '<', gt: '>', '#39': "'" })[name]!);
const encode = (value: string) => value.replace(/&/g, '&amp;');
const spellings = (url: string) => [...new Set([url, url.replace(SITE, ''), encode(url), encode(url.replace(SITE, ''))])];

/** Whether a post's text shows the picture at `url`. */
export function inText(content: string | undefined, url: string): boolean {
	return !!content && spellings(url).some(one => new RegExp(`(?:\\]\\(|src=")(?:https?://(?:www\\.)?caseyagollan\\.com)?${escape(one)}[)"]`).test(content));
}

/** The alt text a post's own text gives the picture at `url`, as Markdown or as an `<img>`. */
export function altInText(content: string | undefined, url: string): string | undefined {
	if (!content) return undefined;
	for (const one of spellings(url)) {
		const at = `(?:https?://(?:www\\.)?caseyagollan\\.com)?${escape(one)}`;
		const markdown = content.match(new RegExp(`!\\[((?:[^\\]\\\\\\n]|\\\\.)*)\\]\\(${at}\\)`));
		if (markdown?.[1].trim()) return markdown[1].replace(/\\([\\[\]])/g, '$1').trim();
		const tag = content.match(new RegExp(`<img\\s[^>]*src="${at}"[^>]*>`))?.[0];
		const alt = tag?.match(/\salt="([^"]*)"/)?.[1];
		if (alt?.trim()) return decode(alt).trim();
	}
	return undefined;
}

/**
 * An article's pictures from its metadata (`featured`, else `photo`), which its page and its card
 * show above the title. Pictures in its text are not looked at, except to borrow the alt text of
 * a featured picture that the text also holds; other post types have none.
 */
export function articleLead(post: Pick<Post, 'type' | 'photo' | 'properties' | 'imageSizes'> & { content?: string }): MediaItem[] {
	if (post.type !== 'article') return [];
	// A picture measured when the site was built carries its size, which its card is laid out by.
	const sized = (item: MediaItem): MediaItem => (post.imageSizes?.[item.url] && !item.width ? { ...item, ...post.imageSizes[item.url] } : item);
	return found(post).map(sized);
}

function found(post: Pick<Post, 'photo' | 'properties'> & { content?: string }): MediaItem[] {
	const featured = featuredMedia(post);
	return featured.length ? featured : post.photo ?? [];
}

/** The pictures a post names as `featured`, with the alt text its words give them where they have none. */
export function featuredMedia(post: Pick<Post, 'properties'> & { content?: string }): MediaItem[] {
	return (post.properties?.featured ?? []).flatMap((value): MediaItem[] => {
		if (typeof value === 'string' && value) {
			const alt = altInText(post.content, value);
			return [alt ? { url: value, alt } : { url: value }];
		}
		const item = value as { value?: unknown; url?: unknown; alt?: unknown } | null;
		const url = item && typeof item === 'object' ? item.value ?? item.url : undefined;
		return typeof url === 'string' && url ? [{ url, alt: typeof item?.alt === 'string' ? item.alt : undefined }] : [];
	});
}

/**
 * The lead split for the article's own page, where its text follows: `above` goes over the title,
 * and `within` are the pictures the text already shows, which stay where the text has them.
 */
export function pageLead(post: Pick<Post, 'type' | 'photo' | 'properties' | 'imageSizes'> & { content?: string }): { above: MediaItem[]; within: MediaItem[] } {
	const lead = articleLead(post);
	const within = lead.filter(item => inText(post.content, item.url));
	return { above: lead.filter(item => !within.includes(item)), within };
}
