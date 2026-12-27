import type { Facets } from '$lib/posts-filter';
import { getAllPosts, getPostsByTag, tagsWithPages } from '$lib/posts';
import { getTagCounts } from '$lib/server/posts-menu';
import { TAG_TREE } from '$lib/data/tag-tree';
import { tagDescendants, tagEntry, tagKey, tagSummary } from '$lib/tag-tree';
import { draftCounts } from '$lib/server/bundled-drafts';
import { outlinedTags, tagSeries } from '$lib/server/tag-outline';
import type { PageServerLoad } from './$types';

export const load: PageServerLoad = async () => {
	const posts = await getAllPosts();
	const hidden = new Set(TAG_TREE.hidden);
	// A tag organized or with an outline has a page even before any of its posts is published.
	const withPages = new Set([...tagsWithPages(posts), ...outlinedTags(), ...TAG_TREE.tags.map((tag) => tagKey(tag.name))]);
	// The organized tags as an outline, then every other tag in the cloud. Hidden ones are in neither.
	// A tag only drafts carry has no page yet: it is listed by name with its drafts.
	const drafts = draftCounts(TAG_TREE);
	// Tags whose outline holds posts or drafts: a shelf of their own above the rest, unfolding in place.
	const series = tagSeries(posts, withPages).filter((one) => one.placing !== 'hidden' && !hidden.has(one.key));
	const progress = new Map(series.map((one) => [one.key, one.progress]));
	const outline = TAG_TREE.tags
		.filter((tag) => !hidden.has(tagKey(tag.name)))
		.map((tag) => {
			const key = tagKey(tag.name);
			const own = withPages.has(key);
			const inDrafts = [key, ...tagDescendants(TAG_TREE, key).map((child) => tagKey(child.name))].reduce((sum, one) => sum + (drafts.get(one) ?? 0), 0);
			return { name: tag.name, key, href: own ? `/tags/${key}/` : undefined, count: own ? getPostsByTag(posts, tag.name).length : 0, drafts: inDrafts, depth: tag.depth, summary: tagSummary(tag.description), series: progress.get(key) };
		});
	const organized = new Set(TAG_TREE.tags.map((tag) => tagKey(tag.name)));
	return {
		postsMenuSelection: {} as Partial<Facets>,
		outline: fixDepths(outline),
		series: series.map((one) => ({ key: one.key, placing: one.placing, name: one.name, href: `/tags/${one.key}/`, summary: tagSummary(tagEntry(TAG_TREE, one.key)?.description ?? '') || undefined, progress: one.progress, lines: one.lines })),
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
