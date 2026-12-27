// Server-only module - parses the Markdown snapshot bundled by Vite
// For client-safe types and constants, import from '$lib/posts-types'

import { building, dev } from '$app/environment';
import { createPostReader } from './server/build-posts';
import { measureMedia } from './server/measure-image';
import { liveMentionCounts } from './server/live-mention-counts';
import { TAG_TREE } from './data/tag-tree';
import { tagDescendants, tagKey, tagSpeller } from './tag-tree';

import type { Post } from './posts-types';

// Re-export client-safe types and functions
export type { Post, MediaItem } from './posts-types';
export { POST_TYPES, POST_TYPE_PLURALS, getPostPermalink, getPostsByDay, rollupIndexPosts } from './posts-types';

// Vite reads these files at build time; no filesystem APIs run in the Worker.
const markdownFiles = import.meta.glob<string>('/content/*/*.md', {
	query: '?raw',
	import: 'default',
	eager: true
});

// Pictures are measured where pages are built or tried out, never by the Worker answering a request.
export const getAllPosts = createPostReader(markdownFiles, building && !dev, building || dev ? measureMedia : undefined, tagSpeller(TAG_TREE), building && !dev ? liveMentionCounts : undefined);

export async function getPostBySlug(slug: string): Promise<Post | null> {
	const posts = await getAllPosts();
	return posts.find(p => p.slug === slug) || null;
}


export function getPostsByType(posts: Post[], type: string): Post[] {
	return posts.filter(p => p.type === type);
}

/**
 * Keeps what `read` works out about a list of posts for as long as that list is held. A build renders
 * thousands of pages from one list; reading every post again for each page made it take minutes.
 */
export function oncePerPosts<T>(read: (posts: Post[]) => T): (posts: Post[]) => T {
	const kept = new WeakMap<Post[], { value: T }>();
	return (posts) => {
		let entry = kept.get(posts);
		if (!entry) kept.set(posts, (entry = { value: read(posts) }));
		return entry.value;
	};
}

const byDay = oncePerPosts((posts) => {
	const days = new Map<string, Post[]>();
	for (const post of posts) {
		const day = post.date.slice(0, 10);
		const held = days.get(day);
		if (held) held.push(post);
		else days.set(day, [post]);
	}
	return days;
});

/** The posts dated one day (YYYY-MM-DD), in the list's order. */
export const postsOnDay = (posts: Post[], day: string): Post[] => byDay(posts).get(day) ?? [];

const tagsOf = (post: Post): string[] => (!post.category ? [] : Array.isArray(post.category) ? post.category : [post.category]);

/** Every tag as written, with how many posts carry it. Shared by everything that reads the same list: do not change it. */
export const getAllTags = oncePerPosts((posts): Map<string, number> => {
	const tags = new Map<string, number>();
	for (const post of posts) for (const tag of tagsOf(post)) tags.set(tag, (tags.get(tag) || 0) + 1);
	return tags;
});

/** Where each lower-case tag's posts are in the list. */
const placesByTag = oncePerPosts((posts) => {
	const places = new Map<string, number[]>();
	posts.forEach((post, index) => {
		for (const tag of new Set(tagsOf(post).map((one) => one.toLowerCase()))) {
			const held = places.get(tag);
			if (held) held.push(index);
			else places.set(tag, [index]);
		}
	});
	return places;
});

/** Posts carrying a tag or any tag organized under it (the tag tree). */
export function getPostsByTag(posts: Post[], tag: string, tree = TAG_TREE): Post[] {
	const tagLower = tag.toLowerCase();
	const wanted = new Set([tagLower, ...tagDescendants(tree, tagLower).map(entry => tagKey(entry.name))]);
	const places = placesByTag(posts);
	const found = new Set([...wanted].flatMap(one => places.get(one) ?? []));
	return [...found].sort((a, b) => a - b).map(index => posts[index]);
}

/** Lower-case tags with a page: every tag a post carries, and every organized tag with such a tag under it. */
export function tagsWithPages(posts: Post[], tree = TAG_TREE): string[] {
	return tree === TAG_TREE ? [...siteTags(posts)] : findTagsWithPages(posts, tree);
}

const siteTags = oncePerPosts((posts) => findTagsWithPages(posts, TAG_TREE));

function findTagsWithPages(posts: Post[], tree: typeof TAG_TREE): string[] {
	const used = new Set([...getAllTags(posts).keys()].map(tag => tag.toLowerCase()));
	for (const entry of tree.tags) {
		const key = tagKey(entry.name);
		if (!used.has(key) && tagDescendants(tree, key).some(child => used.has(tagKey(child.name)))) used.add(key);
	}
	return [...used];
}

