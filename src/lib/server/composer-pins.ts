import { getPostPermalink, type Post } from '../posts-types';
import { parsePins, pinPath, type PinnedPost } from '../composer-pins';
import { articleLead } from '../post-lead';
import { postPreview } from '../post-preview';
import { movedPost } from '../post-slug';
import { indexTitle } from './post-index';

/* Under `private/` in the publishing-state bucket, beside the other owner-only state. */
const KEY = 'private/composer/pins.json';

/** The owner's pinned posts, by address. Throws when the bucket can't be read, so a change never overwrites pins it didn't see. */
export async function readPins(bucket: R2Bucket | undefined): Promise<string[]> {
	const object = await bucket?.get(KEY);
	return parsePins(object ? await object.json() : undefined);
}

export async function writePins(bucket: R2Bucket, pins: string[]): Promise<void> {
	await bucket.put(KEY, JSON.stringify({ pins }), { httpMetadata: { contentType: 'application/json' } });
}

/** The post at an address, or the one that moved from it. */
function postAt(path: string, posts: Post[]): Post | undefined {
	const [, year, month, day, slug] = path.split('/');
	return posts.find((post) => getPostPermalink(post) === path) ?? movedPost(posts, { year, month, day, slug });
}

/** What the sidebar shows of a pinned post. One the build doesn't hold yet is named by its address, so it can still be opened or taken off. */
export function pinnedPost(path: string, posts: Post[]): PinnedPost {
	const post = postAt(path, posts);
	if (!post) return { href: path, title: (path.split('/')[4] ?? path).replace(/-/g, ' ') };
	const text = post.summary || postPreview(post.content, 280);
	const photos = (post.type === 'article' ? articleLead(post) : (post.photo ?? [])).slice(0, 4).map(({ url, alt }) => ({ url, ...(alt ? { alt } : {}) }));
	// A post with no title of its own is named by how it begins, which its text already says.
	const title = post.title || (text ? '' : indexTitle(post));
	return { href: path, title, ...(text ? { text } : {}), ...(photos.length ? { photos } : {}) };
}

/** Whether an address can be pinned: a post the site has. Answers the address to keep. */
export function pinnable(value: unknown, posts: Post[]): string {
	const path = pinPath(value);
	const post = path && postAt(path, posts);
	return post ? getPostPermalink(post) : '';
}
