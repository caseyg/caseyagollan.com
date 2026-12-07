/** Helpers for showing a post's syndication properties as small previews in the editor. */

export type PreviewNetwork = 'bluesky' | 'mastodon';
export interface PreviewPhoto { url: string; alt: string }

/** The network a syndication link points into, when it reads like a post there. */
export function networkOfLink(link: string): PreviewNetwork | undefined {
	try {
		const url = new URL(link);
		if (url.hostname === 'bsky.app' && /^\/profile\/[^/]+\/post\/[^/]+/.test(url.pathname)) return 'bluesky';
		if (/^\/@[^/]+\/\d+\/?$/.test(url.pathname) || /^\/users\/[^/]+\/statuses\/\d+\/?$/.test(url.pathname)) return 'mastodon';
	} catch { /* not a URL */ }
}

export const hostOf = (link: string) => { try { return new URL(link).hostname.replace(/^www\./, ''); } catch { return link; } };

/** A picture value: a URL, or `{ value | url, alt }`. */
export function pictureOf(value: unknown): PreviewPhoto | undefined {
	const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
	const url = typeof value === 'string' ? value : record ? record.value ?? record.url : undefined;
	const alt = record && typeof record.alt === 'string' ? record.alt : '';
	return typeof url === 'string' && /^https?:\/\/\S+$/.test(url) ? { url, alt } : undefined;
}

const IMAGE_PATH = /\.(avif|gif|jpe?g|png|webp|heic)$/i;
/** Whether a URL looks like a picture file. */
export const looksLikeImage = (link: string) => { try { return IMAGE_PATH.test(new URL(link).pathname); } catch { return false; } };

/**
 * Which photos go on each post of a thread. `placement` runs parallel to `photos` (attached photos,
 * then `syndication-photo`): a post number, missing for the first post, -1 for left out.
 */
export function photosByPost(photos: PreviewPhoto[], placement: unknown[] | undefined): Map<number, PreviewPhoto[]> {
	const posts = new Map<number, PreviewPhoto[]>();
	photos.forEach((photo, index) => {
		const value = placement?.[index];
		const post = typeof value === 'number' ? value : typeof value === 'string' && /^-?\d+$/.test(value) ? Number(value) : 0;
		if (post < 0) return;
		posts.set(post, [...(posts.get(post) ?? []), photo]);
	});
	return posts;
}
