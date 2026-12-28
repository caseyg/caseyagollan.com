import type { GalleryItem, MediaKind } from '../media-gallery';
import { fediverseHandle, SITE_IDENTITY } from '../identity';
import { isVideoAddress } from '../markdown-figure';
import { altInText, featuredMedia } from '../post-lead';
import { authored } from '../post-stats';
import { getPostPermalink, type Post } from '../posts-types';
import type { SocialSnapshot } from '../social-snapshots';
import { renderContent } from '../utils/renderContent';
import { contentMedia } from './build-posts';

const isAudioAddress = (url: string) => /\.(mp3|m4a|ogg|oga|wav|aac|flac)$/i.test(url.split(/[?#]/)[0]);
const siteHost = new URL(SITE_IDENTITY.url).hostname;
/** Casey's own accounts, whose posts are on the site themselves. */
const OWN_HANDLES = new Set([`@${siteHost}`, fediverseHandle()]);
const defined = <T extends object>(item: T): T => Object.fromEntries(Object.entries(item).filter(([, value]) => value !== undefined && value !== '')) as T;

const built = new WeakMap<Post[], Record<MediaKind, GalleryItem[]>>();

/**
 * Every picture and every video in the posts, newest post first and in the order each post shows them:
 * attached to the post, featured, or in its words (YouTube players included), then those in the posts it
 * likes, reposts, answers or quotes. A picture seen twice is listed once, at its newest. Left out are
 * link cards' pictures and avatars, which picture a link or a person, and anything behind a content warning.
 */
export function mediaGalleries(posts: Post[]): Record<MediaKind, GalleryItem[]> {
	let galleries = built.get(posts);
	if (galleries) return galleries;
	galleries = { images: [], videos: [] };
	const seen = new Set<string>();
	const add = (kind: MediaKind, item: GalleryItem) => {
		const address = new URL(typeof item.video === 'string' ? item.video : item.src!, SITE_IDENTITY.url).href;
		if (seen.has(address)) return;
		seen.add(address);
		galleries![kind].push(defined(item));
	};
	for (const post of posts) {
		const place = { href: getPostPermalink(post), date: post.date.slice(0, 10) };
		const own = authored(post) || undefined;
		const size = (url: string) => post.imageSizes?.[url];
		for (const { url, alt, width, height, timeline } of post.video ?? []) add('videos', { video: url, alt, width, height, timeline, ...place, own });
		const words = contentMedia(post.content).map((url) => ({ url, alt: altInText(post.content, url), ...size(url) }));
		for (const { url, alt, width, height } of [...featuredMedia(post), ...(post.photo ?? []), ...words]) {
			if (isAudioAddress(url)) continue;
			const sized = { alt, width: width ?? size(url)?.width, height: height ?? size(url)?.height, ...place, own };
			if (isVideoAddress(url)) add('videos', { video: url, timeline: size(url)?.timeline, ...sized });
			else add('images', { src: url, ...sized });
		}
		for (const id of youtubeEmbeds(post)) add('videos', { src: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`, video: true, alt: 'YouTube video', width: 480, height: 360, by: 'YouTube', ...place });
		for (const snapshot of post.socialSnapshots ?? []) addSnapshot(snapshot, place, add);
	}
	built.set(posts, galleries);
	return galleries;
}

function addSnapshot(snapshot: SocialSnapshot, place: { href: string; date: string }, add: (kind: MediaKind, item: GalleryItem) => void): void {
	if (snapshot.warning) return;
	if (!OWN_HANDLES.has(snapshot.author.handle)) {
		const by = snapshot.author.name || snapshot.author.handle;
		for (const { src, alt, width, height } of snapshot.images) add('images', { src, alt, width, height, by, ...place });
		const film = snapshot.video;
		if (film) add('videos', { src: film.poster, video: film.src ?? true, alt: film.alt, width: film.width, height: film.height, timeline: film.timeline, by, ...place });
	}
	if (snapshot.quote) addSnapshot(snapshot.quote, place, add);
}

/** The YouTube players a post's words are drawn with: a bare address, never a link with words of its own. */
function youtubeEmbeds(post: Post): string[] {
	if (!/youtu\.?be/i.test(post.content)) return [];
	return [...renderContent(post.content, post.contentFormat).matchAll(/youtube\.com\/embed\/([\w-]{11})/g)].map((match) => match[1]);
}
