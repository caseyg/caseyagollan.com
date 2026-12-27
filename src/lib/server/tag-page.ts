import type { Facets } from '$lib/posts-filter';
import { getAllPosts, getPostsByTag, getAllTags, tagsWithPages } from '$lib/posts';
import { getFeedEntries } from '$lib/server/posts-feed';
import { firstPage, listMatches, listScope } from '$lib/server/list-pages';
import { postsByDayArray } from '$lib/server/posts-page';
import { error } from '@sveltejs/kit';
import { tagFeeds, type ScopedFeeds } from '$lib/feeds';
import { TAG_TREE } from '$lib/data/tag-tree';
import { tagAncestors, tagChildren, tagDescendants, tagEntry, tagKey, tagSummary } from '$lib/tag-tree';
import { renderContent } from '$lib/utils/renderContent';
import { draftCounts } from '$lib/server/bundled-drafts';
import { TAG_OUTLINES } from '$lib/data/tag-outlines';
import { outlinedTags, tagOutlineLines, tagSeries } from '$lib/server/tag-outline';
import { sameRef, seriesProgress } from '$lib/tag-outline';
import type { RequestEvent } from '@sveltejs/kit';
import { building } from '$app/environment';
import { editorSession } from '$lib/server/publishing/syndication-editor';

/** Every tag organized on /tags/edit, whose page can hold its outline before any post carries it. */
const organizedTags = () => TAG_TREE.tags.map((one) => tagKey(one.name));

/** The tags whose pages are built ahead: with posts, with an outline, or organized. */
export async function builtTags(): Promise<string[]> {
	return [...new Set([...tagsWithPages(await getAllPosts()), ...outlinedTags(), ...organizedTags()])];
}

/** A tag's own selection in the feed: itself and every tag organized under it. */
const tagSelection = (key: string) => ({ tags: [key, ...tagDescendants(TAG_TREE, key).map((one) => tagKey(one.name))] });

/** The built tags that hold both Casey's posts and other people's: each has a "by Casey" page too. */
export async function mixedTags(): Promise<string[]> {
	const entries = await getFeedEntries();
	return (await builtTags()).filter((tag) => listScope(entries, tagSelection(tag.toLowerCase())));
}

type TagEvent = Pick<RequestEvent, 'request' | 'platform' | 'setHeaders'> & { params: { tag: string } };

/**
 * What a tag's page draws. With `own` it is the same page over only what Casey wrote
 * (`/tags/<tag>/casey/`): the header, outline and series stay, the posts under them narrow.
 */
export async function tagPage({ params, request, platform, setHeaders }: TagEvent, own = false) {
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

	// Every series but the hidden, by its lower-case tag: they stand apart in the tag switcher and among the tags under this one.
	const everySeries = tagSeries(allPosts, withPages).filter((one) => one.placing !== 'hidden');
	const series = new Map(everySeries.map((one) => [one.key, one.progress]));
	// The series organized anywhere under this tag show where its outline is, by themselves, unless the outline already lines them up.
	const under = new Set(tagDescendants(TAG_TREE, key).map((one) => tagKey(one.name)).filter((one) => !TAG_TREE.hidden.includes(one)));
	const lined = new Set(outline.map((line) => sameRef(line.ref)));
	const seriesUnder = everySeries
		.filter((one) => under.has(one.key) && !lined.has(sameRef(`/tags/${one.key}/`)))
		.map((one) => ({ name: one.name, href: `/tags/${one.key}/`, summary: tagSummary(tagEntry(TAG_TREE, one.key)?.description ?? '') || undefined, progress: one.progress, lines: one.lines }));

	const feedEntries = await getFeedEntries();
	const selection = tagSelection(key);
	const scope = listScope(feedEntries, selection);
	// A tag with nothing of Casey's, or nothing but, has no page of Casey's own.
	if (own && !scope) throw error(404, `No posts by Casey with tag "${tag}"`);
	const chosen = own ? { ...selection, own: true as const } : selection;
	const { posts: shown, pages } = firstPage(own ? listMatches(feedEntries, chosen) : posts, feedEntries, chosen);

	// Every tag with counts, the series first in Casey's order, then most used first, for the menu on the last crumb; hidden tags stay out of it.
	const hidden = new Set(TAG_TREE.hidden);
	const tagCounts = getAllTags(allPosts);
	const order = new Map(everySeries.map((one, index) => [one.key, index - everySeries.length]));
	const allTags = Array.from(tagCounts.entries())
		.filter(([tagName]) => !hidden.has(tagName.toLowerCase()) || tagName.toLowerCase() === key)
		.sort((a, b) => (order.get(a[0].toLowerCase()) ?? 0) - (order.get(b[0].toLowerCase()) ?? 0) || b[1] - a[1])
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
		seriesUnder,
		postsByDay: postsByDayArray(shown),
		pages,
		// Whose posts: offered where the tag holds Casey's own and other people's.
		scope,
		own,
		totalPosts: posts.length,
		allTags
	};
}
