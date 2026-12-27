// Client-safe shape of the galleries of every image and every video, whatever the type of the post they are in.

/** The two galleries, which are also their addresses: /posts/images and /posts/videos. */
export const MEDIA_KINDS = ['images', 'videos'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_LABELS: Record<MediaKind, string> = { images: 'All images', videos: 'All videos' };
export const MEDIA_ICONS: Record<MediaKind, string> = { images: '🖼️', videos: '🎞️' };

/** One picture or video, as little of it as its tile needs. */
export interface GalleryItem {
	/** The picture, or a video's still when `video` is set; a video with no saved still has none. */
	src?: string;
	/** The film itself, drawn by its first frame when there is no still. True when only the still was saved. */
	video?: string | true;
	alt?: string;
	width?: number;
	height?: number;
	/** The post it is in. */
	href: string;
	/** The post's own local day, YYYY-MM-DD. */
	date: string;
	/** Whose it is, when it came with someone else's post. */
	by?: string;
	/** In Casey's own post, and not from a post it answers or shares. */
	own?: true;
	/** How many the post has, where one tile stands for all of them. */
	count?: number;
}

export const isMediaKind = (value: string): value is MediaKind => (MEDIA_KINDS as readonly string[]).includes(value);

/** The one address of a page of a gallery: `?by=casey` keeps to Casey's own, as in the filtered feed. */
export function mediaHref(kind: MediaKind, own = false, page = 1): string {
	const params = new URLSearchParams();
	if (own) params.set('by', 'casey');
	if (page > 1) params.set('page', String(page));
	return `/posts/${kind}${params.size ? `?${params}` : ''}`;
}
