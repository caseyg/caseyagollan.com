import type { PageServerLoad } from './$types';
import { getAllPosts, getAllTags } from '$lib/posts';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { COMPOSER_HEADERS, composerContext } from '$lib/server/publishing/composer-route';
import { listContentDrafts } from '$lib/server/publishing/content-drafts';
import { publishingConfig } from '$lib/server/publishing/config';
import { readTagTree, tagUses } from '$lib/server/tag-tree';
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
	const published = getAllTags(await getAllPosts());
	if (url.hostname !== 'caseyagollan.com' && url.searchParams.get('owner') === 'demo') {
		return { signedIn: true as const, demo: true, csrf: '', tree: TAG_TREE, ...tagUses(TAG_TREE, published, DEMO_DRAFT_TAGS) };
	}
	if (!publishingConfig(platform?.env)) return { signedIn: false as const };
	const context = await composerContext(request, platform?.env);
	if (!context) return { signedIn: false as const };
	const [tree, composer, content] = await Promise.all([
		readTagTree(context.config),
		context.drafts ? context.drafts.list().catch(() => []) : Promise.resolve([]),
		listContentDrafts(context.config, fetch, bundledDraftPaths()).then(({ drafts }) => drafts, () => [])
	]);
	const drafts = [...composer.map((draft) => draft.tags), ...content.map((draft) => draft.tags)];
	return { signedIn: true as const, demo: false, csrf: context.session.csrf, tree, ...tagUses(tree, published, drafts) };
};
