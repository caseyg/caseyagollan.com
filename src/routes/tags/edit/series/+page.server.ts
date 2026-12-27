import type { PageServerLoad } from './$types';
import { getAllPosts } from '$lib/posts';
import { TAG_OUTLINES } from '$lib/data/tag-outlines';
import { TAG_TREE } from '$lib/data/tag-tree';
import { seriesRows } from '$lib/series-outliner/rows';
import { arrangeSeries } from '$lib/series-places';
import { COMPOSER_HEADERS, composerContext } from '$lib/server/publishing/composer-route';
import { publishingConfig } from '$lib/server/publishing/config';
import { allDrafts } from '$lib/server/all-drafts';
import { linkedTags } from '$lib/server/series-save';
import { readTagOutlines, seriesToEdit, type OwnerDrafts } from '$lib/server/tag-outline';
import { readTagTree } from '$lib/server/tag-tree';
import { sameRef, type TagOutline } from '$lib/tag-outline';
import { tagKey, type TagTree } from '$lib/tag-tree';

export const prerender = false;

/**
 * Every series as one document, in the order `/tags` lists them, for the signed-in owner to edit,
 * with the tags they nest by and all a line can link. `?owner=demo` off production opens it with the build's outlines and no
 * drafts but those on them.
 */
export const load: PageServerLoad = async ({ request, url, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	const posts = await getAllPosts();
	const opened = (outlines: TagOutline[], tree: TagTree, drafts: OwnerDrafts) => {
		const { series, pool } = seriesToEdit(posts, drafts, linkedTags(posts, outlines), outlines);
		return { rows: seriesRows(arrangeSeries(series.map((one) => ({ ...one, key: tagKey(one.tag) })), tree.series)), pool, tree };
	};
	if (url.hostname !== 'caseyagollan.com' && url.searchParams.get('owner') === 'demo') {
		const { rows, pool } = opened(TAG_OUTLINES, TAG_TREE, { composer: [], content: [] });
		const drafts = new Map(rows.filter((row) => row.draft).map((row) => [sameRef(row.ref), { ref: row.ref, title: row.title, draft: true as const, kind: 'draft' as const }]));
		return { signedIn: true as const, demo: true, csrf: '', rows, pool: [...drafts.values(), ...pool], tree: TAG_TREE };
	}
	if (!publishingConfig(platform?.env)) return { signedIn: false as const };
	const context = await composerContext(request, platform?.env);
	if (!context) return { signedIn: false as const };
	const [outlines, tree, drafts] = await Promise.all([readTagOutlines(context.config), readTagTree(context.config), allDrafts(platform?.env)]);
	return { signedIn: true as const, demo: false, csrf: context.session.csrf, ...opened(outlines, tree, drafts) };
};
