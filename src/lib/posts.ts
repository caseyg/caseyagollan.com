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

export function getAllTags(posts: Post[]): Map<string, number> {
	const tags = new Map<string, number>();

	for (const post of posts) {
		if (!post.category) continue;

		const categories = Array.isArray(post.category) ? post.category : [post.category];
		for (const cat of categories) {
			tags.set(cat, (tags.get(cat) || 0) + 1);
		}
	}

	return tags;
}

/** Posts carrying a tag or any tag organized under it (the tag tree). */
export function getPostsByTag(posts: Post[], tag: string, tree = TAG_TREE): Post[] {
	const tagLower = tag.toLowerCase();
	const wanted = new Set([tagLower, ...tagDescendants(tree, tagLower).map(entry => tagKey(entry.name))]);
	return posts.filter(post => {
		if (!post.category) return false;
		const categories = Array.isArray(post.category) ? post.category : [post.category];
		return categories.some(cat => wanted.has(cat.toLowerCase()));
	});
}

/** Lower-case tags with a page: every tag a post carries, and every organized tag with such a tag under it. */
export function tagsWithPages(posts: Post[], tree = TAG_TREE): string[] {
	const used = new Set([...getAllTags(posts).keys()].map(tag => tag.toLowerCase()));
	for (const entry of tree.tags) {
		const key = tagKey(entry.name);
		if (!used.has(key) && tagDescendants(tree, key).some(child => used.has(tagKey(child.name)))) used.add(key);
	}
	return [...used];
}

