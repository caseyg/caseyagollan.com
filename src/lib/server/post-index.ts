import { getPostPermalink, type Post } from '../posts-types';
import { postTags } from '../posts-filter';
import { plainExcerpt } from '../post-stats';
import type { IndexItem } from '../post-index';

const LONGEST = 90;
const ANSWERS: Record<string, string> = { like: 'like-of', repost: 'repost-of', reply: 'in-reply-to', bookmark: 'bookmark-of' };

function where(address: string): string {
	try { const url = new URL(address); return `${url.hostname.replace(/^www\./, '')}${url.pathname === '/' ? '' : url.pathname}`; } catch { return address; }
}

/** The words a post is listed by: its title, how it begins, or what it answers. */
export function indexTitle(post: Post): string {
	const snapshot = post.socialSnapshots?.[0];
	const answered = post.properties?.[ANSWERS[post.type]]?.[0];
	const own = post.title || plainExcerpt(post.content, LONGEST);
	const theirs = snapshot ? [snapshot.author.name?.trim() || snapshot.author.handle, plainExcerpt(snapshot.html ?? '', LONGEST)].filter(Boolean).join(': ') : '';
	const text = (post.type === 'like' || (post.type === 'repost' && !own) ? theirs || own : own || theirs)
		|| (typeof answered === 'string' ? where(answered) : '')
		|| (post.photo?.length ? 'Photo' : '') || post.slug;
	return text.length > LONGEST ? `${text.slice(0, LONGEST - 1)}…` : text;
}

/** Every public post as one line of the /posts index, newest first. */
export function postIndex(posts: Post[]): IndexItem[] {
	return posts.map((post) => {
		const tags = [...new Set(postTags(post).map((tag) => tag.toLowerCase()))];
		const href = getPostPermalink(post);
		return { key: href, href, kind: post.type, title: indexTitle(post), date: post.date.slice(0, 10), ...(tags.length ? { tags } : {}) };
	});
}
