import type { MediaItem, Post } from './posts-types';

/**
 * An article's pictures from its metadata (`featured`, else `photo`), which its page and its card
 * show above the title. Pictures in its text are not looked at; other post types have none.
 */
export function articleLead(post: Pick<Post, 'type' | 'photo' | 'properties'>): MediaItem[] {
	if (post.type !== 'article') return [];
	const featured = (post.properties?.featured ?? []).flatMap((value): MediaItem[] => {
		if (typeof value === 'string' && value) return [{ url: value }];
		const item = value as { value?: unknown; url?: unknown; alt?: unknown } | null;
		const url = item && typeof item === 'object' ? item.value ?? item.url : undefined;
		return typeof url === 'string' && url ? [{ url, alt: typeof item?.alt === 'string' ? item.alt : undefined }] : [];
	});
	return featured.length ? featured : post.photo ?? [];
}
