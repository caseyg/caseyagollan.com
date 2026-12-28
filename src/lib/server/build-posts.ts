import { parsePost, PLURAL_TO_SINGULAR, isPublicPost } from './parse-post';
import type { Post } from '../posts-types';
import type { MediaMeasure } from './measure-image';
import type { MentionCounts } from '../webmentions';
import type { SocialSnapshot } from '../social-snapshots';
import { articleLead, featuredMedia } from '../post-lead';
import { getPostPermalink } from '../posts-types';
import { bookmarkedVideo, embeddedVideos, playerAddress } from '../embedded-video';

/**
 * Reuse parsing during prerendering, while allowing fresh reads in development. With `measure`, every
 * picture and video a post shows gets its size, so pages keep their room while they load: an article's
 * main image and what is in the words in `imageSizes`, and photos, videos, link cards and saved social
 * posts on the thing itself.
 *
 * `spellTag` writes each post's tags as the site spells them: the tag tree's names, with renamed
 * tags under their new names (`tagSpeller` in tag-tree.ts), each once.
 *
 * `counts` reads every post's likes, reposts and replies as the site has them, for `mentionCounts`.
 */
export function createPostReader(markdownFiles: Record<string, string>, cache: boolean, measure?: (url: string) => Promise<MediaMeasure | undefined>, spellTag?: (tag: string) => string, counts?: () => Promise<Record<string, MentionCounts> | null>) {
	const build = async (): Promise<Post[]> => {
		const posts: Post[] = [];
		for (const [path, markdown] of Object.entries(markdownFiles)) {
			const [, , type, file] = path.split('/');
			if (!Object.hasOwn(PLURAL_TO_SINGULAR, type)) continue;
			const post = parsePost(markdown, type, file);
			if (spellTag && post.category) post.category = respell(post.category, spellTag);
			// Indexes and prerender discovery share this list. Draft URLs use the GitHub fallback.
			if (!post.draft && isPublicPost(post)) posts.push(post);
		}
		picturedChildren(posts);
		if (measure) {
			// A thousand-odd pictures are read, a few at a time.
			await eachLimited(posts, MEASURE_AT_ONCE, async (post) => {
				const [lead] = articleLead(post);
				for (const url of new Set([...(lead ? [lead.url] : []), ...featuredMedia(post).map((item) => item.url), ...contentMedia(post.content), ...[...embeddedVideos(post.content), bookmarkedVideo(post) ?? []].flat().map(playerAddress)])) {
					const size = await measure(url);
					if (size) post.imageSizes = { ...post.imageSizes, [url]: size };
				}
				for (const item of [...(post.photo ?? []), ...(post.video ?? [])]) {
					if (!(item.width && item.height)) Object.assign(item, await measure(item.url));
				}
				for (const preview of post.linkPreviews ?? []) if (preview.image) preview.imageSize = await measure(preview.image);
				for (const snapshot of post.socialSnapshots ?? []) await measureSnapshot(snapshot, measure);
			});
		}
		const known = await counts?.();
		if (known) for (const post of posts) {
			const count = known[getPostPermalink(post)];
			if (count) post.mentionCounts = count;
		}
		posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
		return posts;
	};
	// The promise is kept, not its result, so pages rendered at the same time share one reading.
	let cached: Promise<Post[]> | undefined;
	return (): Promise<Post[]> => (cache ? (cached ??= build()) : build());
}

const MEASURE_AT_ONCE = 24;

/** Sizes a saved social post's pictures, video and link card, and those of the posts it quotes. */
async function measureSnapshot(snapshot: SocialSnapshot, measure: (url: string) => Promise<MediaMeasure | undefined>): Promise<void> {
	for (const image of snapshot.images) Object.assign(image, await measure(image.src));
	const film = snapshot.video?.src ?? snapshot.video?.poster;
	if (film) Object.assign(snapshot.video!, await measure(film));
	if (snapshot.preview?.image) snapshot.preview.imageSize = await measure(snapshot.preview.image);
	if (snapshot.quote) await measureSnapshot(snapshot.quote, measure);
}

/** The addresses of the pictures and videos written into a post's words, as Markdown images or HTML. */
export function contentMedia(content: string | undefined): string[] {
	if (!content) return [];
	const found = new Set<string>();
	for (const match of content.matchAll(/!\[(?:[^\[\]\\]|\\.|\[[^\]]*\])*\]\(\s*<?(https?:\/\/[^)\s>]+)/g)) found.add(match[1]);
	for (const match of content.matchAll(/<(?:img|video|source)\b[^>]*?\ssrc="(https?:\/\/[^"]+)"/g)) found.add(match[1]);
	return [...found];
}

/** Finds the small picture (`featured`) of each of the site's own posts in a collection, so the collection can show them. */
function picturedChildren(posts: Post[]): void {
	const pictures = new Map(posts.flatMap((post) => (typeof post.properties?.featured?.[0] === 'string' ? [[getPostPermalink(post), post.properties.featured[0]] as const] : [])));
	if (!pictures.size) return;
	for (const post of posts) {
		const found = (post.properties?.children ?? []).flatMap((child) => {
			const url = (child as { properties?: Record<string, unknown[]> } | null)?.properties?.url?.[0];
			const picture = typeof url === 'string' && url.startsWith('https://caseyagollan.com/') ? pictures.get(new URL(url).pathname) : undefined;
			return picture ? [[url as string, picture]] : [];
		});
		if (found.length) post.childPictures = Object.fromEntries(found);
	}
}

function respell(category: string | string[], spellTag: (tag: string) => string): string | string[] {
	if (!Array.isArray(category)) return spellTag(category);
	const seen = new Set<string>();
	return category.map(spellTag).filter((tag) => !seen.has(tag.toLowerCase()) && !!seen.add(tag.toLowerCase()));
}

/** Run `work` on every item, at most `limit` at once. */
async function eachLimited<T>(items: T[], limit: number, work: (item: T) => Promise<void>): Promise<void> {
	let next = 0;
	const worker = async () => {
		while (next < items.length) await work(items[next++]);
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
}
