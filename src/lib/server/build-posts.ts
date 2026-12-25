import { parsePost, PLURAL_TO_SINGULAR, isPublicPost } from './parse-post';
import type { Post } from '../posts-types';
import type { ImageSize } from '../image-size';
import { articleLead } from '../post-lead';

/**
 * Reuse parsing during prerendering, while allowing fresh reads in development. With `measure`, each
 * article's main image gets its size (`imageSizes`), which its card is laid out by, and each post's first
 * photo gets its `width` and `height`, so photo grids keep their shape while pictures load.
 */
/**
 * `spellTag` writes each post's tags as the site spells them: the tag tree's names, with renamed
 * tags under their new names (`tagSpeller` in tag-tree.ts), each once.
 */
export function createPostReader(markdownFiles: Record<string, string>, cache: boolean, measure?: (url: string) => Promise<ImageSize | undefined>, spellTag?: (tag: string) => string) {
	let cached: Post[] | undefined;
	return async (): Promise<Post[]> => {
		if (cached) return cached;
		const posts: Post[] = [];
		for (const [path, markdown] of Object.entries(markdownFiles)) {
			const [, , type, file] = path.split('/');
			if (!Object.hasOwn(PLURAL_TO_SINGULAR, type)) continue;
			const post = parsePost(markdown, type, file);
			if (spellTag && post.category) post.category = respell(post.category, spellTag);
			// Indexes and prerender discovery share this list. Draft URLs use the GitHub fallback.
			if (!post.draft && isPublicPost(post)) posts.push(post);
		}
		if (measure) {
			// A thousand-odd pictures are read, a few at a time.
			await eachLimited(posts, MEASURE_AT_ONCE, async (post) => {
				const [lead] = articleLead(post);
				const size = lead && (await measure(lead.url));
				if (size) post.imageSizes = { [lead.url]: size };
				const first = post.photo?.[0];
				if (first && !(first.width && first.height)) {
					const photoSize = await measure(first.url);
					if (photoSize) post.photo![0] = { ...first, ...photoSize };
				}
			});
		}
		posts.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
		if (cache) cached = posts;
		return posts;
	};
}

const MEASURE_AT_ONCE = 24;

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
