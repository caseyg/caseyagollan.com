// Client-safe shape of the galleries of every image and every video, whatever the type of the post they are in.

/** The two galleries, which are also their addresses: /posts/images and /posts/videos. */
export const MEDIA_KINDS = ['images', 'videos'] as const;
export type MediaKind = (typeof MEDIA_KINDS)[number];

export const MEDIA_LABELS: Record<MediaKind, string> = { images: 'All images', videos: 'All videos' };
export const MEDIA_ICONS: Record<MediaKind, string> = { images: '🖼️', videos: '🎞️' };

/** The kinds of post that show as a wall of tiles when they are alone, by the names their addresses have. */
export const WALLS = { photos: 'photo', videos: 'video' } as const;
export type WallName = keyof typeof WALLS;
export type WallType = (typeof WALLS)[WallName];
export const isWallName = (value: string): value is WallName => Object.hasOwn(WALLS, value);
export const wallName = (type: WallType): WallName => (type === 'photo' ? 'photos' : 'videos');

/** How a wall of videos shows them: by a picture of each, or by the timelenses of those that have one. */
export type GalleryView = 'thumbnails' | 'timelens';
export const galleryView = (params: URLSearchParams): GalleryView => (params.get('view') === 'timelens' ? 'timelens' : 'thumbnails');

/** An address on this site with the view kept in it (`?view=timelens`); thumbnails need no saying. */
export function withView(href: string, view: GalleryView): string {
	const [path, query] = href.split('?');
	const params = new URLSearchParams(query);
	if (view === 'timelens') params.set('view', view);
	else params.delete('view');
	return `${path}${params.size ? `?${params.toString().replaceAll('%2C', ',')}` : ''}`;
}

/** One picture or video, as little of it as its tile needs. */
export interface GalleryItem {
	/** The picture, or a video's still when `video` is set; a video with no saved still has none. */
	src?: string;
	/** The film itself, drawn by its first frame when there is no still. True when only the still was saved. */
	video?: string | true;
	alt?: string;
	/** Names a video's Timelens files. */
	timeline?: string;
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

/** What tells one tile from another. */
export const galleryKey = (item: GalleryItem): string => `${item.href} ${typeof item.video === 'string' ? item.video : item.src}`;

/** How many tiles are fetched at a time. */
export const GALLERY_PAGE = 60;

/** What the page needs of a whole gallery to lay its wall out and jump about in it, without what is in the tiles. */
export interface GalleryPlan {
	/** Each tile's height over its width; 1 where it isn't known. */
	shapes: number[];
	/** Every month with something in it, as `YYYY-MM`, newest first, and its first tile. */
	months: [month: string, first: number][];
	/** The videos that have a timelens. */
	strips: GalleryItem[];
}

export function galleryPlan(items: GalleryItem[]): GalleryPlan {
	const months: GalleryPlan['months'] = [];
	items.forEach((item, i) => {
		const month = item.date.slice(0, 7);
		if (months.at(-1)?.[0] !== month) months.push([month, i]);
	});
	return { shapes: items.map(({ width, height }) => (width && height ? Math.round((height / width) * 1000) / 1000 : 1)), months, strips: items.filter((item) => item.timeline) };
}

/** Whether a wall gets a scrubber: enough of it, over more than a month, to be worth jumping about in. */
export const scrubs = ({ shapes, months }: Pick<GalleryPlan, 'shapes' | 'months'>): boolean => months.length > 1 && shapes.length > 30;

/** Where a page of a gallery's tiles is fetched as the wall is scrolled to it. */
export const tilesPath = (kind: MediaKind, own: boolean, page: number): string => `/posts/${kind}/page.json?${new URLSearchParams({ ...(own ? { by: 'casey' } : {}), page: String(page) })}`;
