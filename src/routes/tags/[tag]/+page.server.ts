import type { Facets } from '$lib/posts-filter';
import { getAllPosts, getPostsByTag, getPostsByDay, getAllTags, tagsWithPages } from '$lib/posts';
import { error } from '@sveltejs/kit';
import type { PageServerLoad } from './$types';
import { tagFeeds, type ScopedFeeds } from '$lib/feeds';
import { TAG_TREE } from '$lib/data/tag-tree';
import { tagAncestors, tagChildren, tagEntry, tagKey } from '$lib/tag-tree';
import { renderContent } from '$lib/utils/renderContent';
import { draftCounts } from '$lib/server/bundled-drafts';
import { TAG_OUTLINES } from '$lib/data/tag-outlines';
import { outlinedTags, tagOutlineLines } from '$lib/server/tag-outline';
import type { EntryGenerator } from './$types';

/** Every tag with posts, and every tag with an outline, which has a page before any of its posts is published. */
export const entries: EntryGenerator = async () => [...new Set([...tagsWithPages(await getAllPosts()), ...outlinedTags()])].map((tag) => ({ tag }));

export const load: PageServerLoad = async ({ params }) => {
	const { tag } = params;
	const key = tag.toLowerCase();

	const allPosts = await getAllPosts();
	// A tag's page holds its own posts and those of every tag organized under it.
	const posts = getPostsByTag(allPosts, tag);

	const withPages = new Set([...tagsWithPages(allPosts), ...outlinedTags()]);
	// A series lined up in an outline: its posts, the tags under it and its drafts' working titles.
	const outline = tagOutlineLines(tag, allPosts, withPages);

	if (posts.length === 0 && !outline.length) {
		throw error(404, `No posts found with tag "${tag}"`);
	}

	const postsByDay = getPostsByDay(posts);
	const postsByDayArray = Array.from(postsByDay.entries()).sort((a, b) => b[0].localeCompare(a[0]));

	// Every tag with counts, most used first, for the menu on the last crumb; hidden tags stay out of it.
	const hidden = new Set(TAG_TREE.hidden);
	const tagCounts = getAllTags(allPosts);
	const allTags = Array.from(tagCounts.entries())
		.filter(([tagName]) => !hidden.has(tagName.toLowerCase()) || tagName.toLowerCase() === key)
		.sort((a, b) => b[1] - a[1])
		.map(([tagName, count]) => ({
			value: tagName,
			label: `#${tagName}`,
			href: `/tags/${tagName.toLowerCase()}/`,
			count
		}));

	const link = (entry: { name: string }) => ({ name: entry.name, href: `/tags/${tagKey(entry.name)}/` });
	const entry = tagEntry(TAG_TREE, key);
	const name = entry?.name ?? allTags.find((one) => one.value.toLowerCase() === key)?.value ?? TAG_OUTLINES.find((one) => tagKey(one.tag) === key)?.tag ?? tag;

	return {
		postsMenuSelection: { tags: [tag] } as Partial<Facets>,
		tag,
		name,
		description: entry?.description ? renderContent(entry.description, 'markdown') : '',
		parents: tagAncestors(TAG_TREE, key).filter((one) => withPages.has(tagKey(one.name))).map(link),
		children: tagChildren(TAG_TREE, key)
			.filter((one) => !hidden.has(tagKey(one.name)))
			.flatMap((one): { name: string; key: string; href?: string; count?: number; drafts?: number }[] => {
				const child = tagKey(one.name);
				if (withPages.has(child)) return [{ ...link(one), key: child, count: getPostsByTag(allPosts, child).length }];
				// A tag only drafts carry has no page yet: it shows by name, with the drafts the build knows of.
				return [{ name: one.name, key: child, drafts: draftCounts(TAG_TREE).get(child) ?? 0 }];
			}),
		feeds: { title: `#${key}`, feeds: posts.length ? tagFeeds(tag) : [] } satisfies ScopedFeeds,
		outline,
		postsByDay: postsByDayArray,
		totalPosts: postsByDayArray.reduce((count, [, entries]) => count + entries.length, 0),
		allTags
	};
};
