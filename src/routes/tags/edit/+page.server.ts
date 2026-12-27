import type { PageServerLoad } from './$types';
import { getAllPosts, getAllTags, tagsWithPages } from '$lib/posts';
import { COMPOSER_HEADERS, composerContext } from '$lib/server/publishing/composer-route';
import { publishingConfig } from '$lib/server/publishing/config';
import { ownerDraftTags, readTagTree, tagUses } from '$lib/server/tag-tree';
import { outlinedTags, readTagOutlines, tagSeries } from '$lib/server/tag-outline';
import { TAG_OUTLINES } from '$lib/data/tag-outlines';
import { tagKey, type TagTree } from '$lib/tag-tree';
import type { TagOutline } from '$lib/tag-outline';
import { TAG_TREE } from '$lib/data/tag-tree';

export const prerender = false;

/** Sample drafts' tags, for trying the editor where no drafts can be read (`?owner=demo` off production). */
const DEMO_DRAFT_TAGS = [['changelog', 'otso'], ['otso', 'remarkable'], ['ftrain'], ['teaching', 'ai']];

/**
 * Every tag the posts and drafts use, with the tree as the content repository has it now, for the
 * signed-in owner to organize. Drafts are read from wherever they are kept: the drafts hub or
 * repository, and the content repository (marked draft, or on an open pull request).
 */
export const load: PageServerLoad = async ({ request, url, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	const posts = await getAllPosts();
	const published = getAllTags(posts);
	/** The series to arrange: names and how far each has come. */
	const series = (tree: TagTree, outlines: TagOutline[]) =>
		tagSeries(posts, new Set([...tagsWithPages(posts), ...outlinedTags(outlines), ...tree.tags.map((tag) => tagKey(tag.name))]), outlines, tree.series).map(({ key, name, progress }) => ({ key, name, progress }));
	if (url.hostname !== 'caseyagollan.com' && url.searchParams.get('owner') === 'demo') {
		return { signedIn: true as const, demo: true, csrf: '', tree: TAG_TREE, series: series(TAG_TREE, TAG_OUTLINES), ...tagUses(TAG_TREE, published, DEMO_DRAFT_TAGS) };
	}
	if (!publishingConfig(platform?.env)) return { signedIn: false as const };
	const context = await composerContext(request, platform?.env);
	if (!context) return { signedIn: false as const };
	const [tree, outlines, drafts] = await Promise.all([readTagTree(context.config), readTagOutlines(context.config), ownerDraftTags(context)]);
	return { signedIn: true as const, demo: false, csrf: context.session.csrf, tree, series: series(tree, outlines), ...tagUses(tree, published, drafts) };
};
