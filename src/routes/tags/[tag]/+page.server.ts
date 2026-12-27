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
import { outlinedTags, tagOutlineLines, tagSeries } from '$lib/server/tag-outline';
import { seriesProgress } from '$lib/tag-outline';
import type { EntryGenerator } from './$types';
import { building } from '$app/environment';
import { editorSession } from '$lib/server/publishing/syndication-editor';

/** Every tag organized on /tags/edit, whose page can hold its outline before any post carries it. */
const organizedTags = () => TAG_TREE.tags.map((one) => tagKey(one.name));

/** Built ahead: tags with posts, with an outline, or organized. Any other tag's page is drawn when asked, for the owner only. */
export const prerender = 'auto';

export const entries: EntryGenerator = async () => [...new Set([...tagsWithPages(await getAllPosts()), ...outlinedTags(), ...organizedTags()])].map((tag) => ({ tag }));

export const load: PageServerLoad = async ({ params, request, platform, setHeaders }) => {
	const { tag } = params;
	const key = tag.toLowerCase();

	const allPosts = await getAllPosts();
	// A tag's page holds its own posts and those of every tag organized under it.
	const posts = getPostsByTag(allPosts, tag);

	const withPages = new Set([...tagsWithPages(allPosts), ...outlinedTags(), ...organizedTags()]);
	// A series lined up in an outline: its posts, the tags under it and its drafts' working titles.
	const outline = tagOutlineLines(tag, allPosts, withPages);

	// A tag on nothing published and not organized, such as one only drafts carry, has a page for the owner alone.
	if (posts.length === 0 && !outline.length && !withPages.has(key)) {
		if (building || !(await editorSession(request, platform?.env ?? {}).catch(() => null))) throw error(404, `No posts found with tag "${tag}"`);
		setHeaders({ 'cache-control': 'no-store' });
	}

	// Every series, by its lower-case tag: they stand apart in the tag switcher and among the tags under this one.
	const series = new Map(tagSeries(allPosts, withPages).map((one) => [one.key, one.progress]));

	const postsByDay = getPostsByDay(posts);
	const postsByDayArray = Array.from(postsByDay.entries()).sort((a, b) => b[0].localeCompare(a[0]));

	// Every tag with counts, most used first, for the menu on the last crumb; hidden tags stay out of it.
	const hidden = new Set(TAG_TREE.hidden);
	const tagCounts = getAllTags(allPosts);
	const allTags = Array.from(tagCounts.entries())
		.filter(([tagName]) => !hidden.has(tagName.toLowerCase()) || tagName.toLowerCase() === key)
		.sort((a, b) => Number(series.has(b[0].toLowerCase())) - Number(series.has(a[0].toLowerCase())) || b[1] - a[1])
		.map(([tagName, count]) => ({
			value: tagName,
			label: `#${tagName}`,
			href: `/tags/${tagName.toLowerCase()}/`,
			count,
			...(series.size ? { group: series.has(tagName.toLowerCase()) ? 'Series' : 'Tags' } : {})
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
			.flatMap((one): { name: string; key: string; href?: string; count?: number; drafts?: number; series?: { published: number; total: number } }[] => {
				const child = tagKey(one.name);
				if (withPages.has(child)) return [{ ...link(one), key: child, count: getPostsByTag(allPosts, child).length, series: series.get(child) }];
				// A tag only drafts carry has no page yet: it shows by name, with the drafts the build knows of.
				return [{ name: one.name, key: child, drafts: draftCounts(TAG_TREE).get(child) ?? 0 }];
			}),
		feeds: { title: `#${key}`, feeds: posts.length ? tagFeeds(tag) : [] } satisfies ScopedFeeds,
		outline,
		series: seriesProgress(outline),
		postsByDay: postsByDayArray,
		totalPosts: postsByDayArray.reduce((count, [, entries]) => count + entries.length, 0),
		allTags
	};
};
