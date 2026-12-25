import type { Facets } from '$lib/posts-filter';
import { getAllPosts, getPostsByTag, tagsWithPages } from '$lib/posts';
import { getTagCounts } from '$lib/server/posts-menu';
import { TAG_TREE } from '$lib/data/tag-tree';
import { tagKey, tagSummary } from '$lib/tag-tree';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const posts = await getAllPosts();
	const hidden = new Set(TAG_TREE.hidden);
	const withPages = new Set(tagsWithPages(posts));
	// The organized tags as an outline, then every other tag in the cloud. Hidden ones are in neither.
	const outline = TAG_TREE.tags
		.filter((tag) => withPages.has(tagKey(tag.name)) && !hidden.has(tagKey(tag.name)))
		.map((tag) => ({ name: tag.name, href: `/tags/${tagKey(tag.name)}/`, count: getPostsByTag(posts, tag.name).length, depth: tag.depth, summary: tagSummary(tag.description) }));
	const organized = new Set(TAG_TREE.tags.map((tag) => tagKey(tag.name)));
	return {
		postsMenuSelection: {} as Partial<Facets>,
		outline: fixDepths(outline),
		tags: getTagCounts(posts).filter((tag) => !hidden.has(tag.name.toLowerCase()) && !organized.has(tag.name.toLowerCase()))
	};
};

/** With some tags left out, a row can't sit more than one level under the row before it. */
function fixDepths<T extends { depth: number }>(rows: T[]): T[] {
	let last = -1;
	return rows.map((row) => {
		const depth = Math.min(row.depth, last + 1);
		last = depth;
		return { ...row, depth };
	});
}
