import type { RequestHandler } from './$types';
import { cleanTagChange, cleanTagSteps, cleanTagTree, editTag, tagChildren, tagSpeller, tagEntry, takeSteps, takenNames, tagKey, tagName, tagParent, withEveryTag } from '$lib/tag-tree';
import { cleanNewTitles, cleanWrittenOutline, setOutline, withNewTitles, withRenamedTags, type OutlineCandidate } from '$lib/tag-outline';
import { placesInOrder } from '$lib/series-places';
import { draftSeries } from '$lib/server/series-save';
import { retitle } from '$lib/server/series-titles';
import { tagOutlinesChange } from '$lib/server/tag-outline';
import { commitTagTree, ownerDraftTags, readTagTree, tagUses, type TaggedFile } from '$lib/server/tag-tree';
import { composerContext } from '$lib/server/publishing/composer-route';
import { getAllTags } from '$lib/posts';
import { TAG_TREE } from '$lib/data/tag-tree';
import { getAllPosts } from '$lib/posts';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { ProtocolError } from '$lib/server/publishing/auth';
import { publishingConfig } from '$lib/server/publishing/config';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

import { renderContent } from '$lib/utils/renderContent';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/**
 * How many posts and drafts carry each tag, drafts kept anywhere counted, for the signed-in owner's
 * view of the prerendered tag pages. Visitors get 401: whose drafts carry what stays the owner's.
 */
export const GET: RequestHandler = async ({ request, url, platform }) => {
	const context = await composerContext(request, platform?.env).catch(() => null);
	if (!context) return Response.json({ error: 'Sign in to see drafts.' }, { status: 401, headers: PRIVATE });
	const wanted = url.searchParams.get('tag');
	if (wanted === null) {
		const { uses } = tagUses(TAG_TREE, getAllTags(await getAllPosts()), await ownerDraftTags(context));
		return Response.json({ uses }, { headers: PRIVATE });
	}
	// `?tag=`: the tag as the content repository has it now, for editing on its page, with every tag in use to offer.
	const [tree, drafts] = await Promise.all([readTagTree(context.config), ownerDraftTags(context)]);
	const { uses, names } = tagUses(tree, getAllTags(await getAllPosts()), drafts);
	const key = tagKey(tagSpeller(tree)(wanted));
	const entry = tagEntry(tree, key);
	const all = withEveryTag(tree, uses, names).tags.map((tag) => tag.name);
	return Response.json(
		{
			csrf: context.session.csrf,
			uses,
			tag: { name: entry?.name ?? names[key] ?? wanted, description: entry?.description ?? '', hidden: tree.hidden.includes(key), parent: tagParent(tree, key)?.name ?? null, children: tagChildren(tree, key).map((tag) => tag.name) },
			tags: all.sort((a, b) => (uses[tagKey(b)]?.posts ?? 0) - (uses[tagKey(a)]?.posts ?? 0) || a.localeCompare(b))
		},
		{ headers: PRIVATE }
	);
};

/**
 * Saves how the tags are organized: owner only, with the session's CSRF token. The tree is
 * committed to the content repository as `pages/tags/tags.md`, and the rebuild that follows
 * carries it to every page. `{ action: 'tag', tag, … }` changes one tag and its outline;
 * `{ action: 'series', series: [{ tag, entries }], order }` the outlines given and the order series
 * are listed in. Outline lines with no `ref` become article drafts first. With either, `titles: [{ ref, title }]`
 * renames posts and drafts, on every outline too; their addresses stay. Each is one commit.
 */
export const POST: RequestHandler = async ({ request, platform }) => {
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return Response.json({ error: 'Sign in to change the tags.' }, { status: 401, headers: PRIVATE });
	try {
		await validateEditorSubmission(request, session, request.headers.get('x-csrf-token'));
	} catch (cause) {
		if (cause instanceof ProtocolError) return Response.json({ error: cause.message }, { status: cause.status, headers: PRIVATE });
		throw cause;
	}
	const body = (await request.json().catch(() => null)) as unknown;
	if (!body || typeof body !== 'object') return Response.json({ error: 'That isn’t a list of tags.' }, { status: 400, headers: PRIVATE });
	const config = publishingConfig(env ?? {});
	if (!config) return Response.json({ error: 'The tags can’t be saved here.' }, { status: 503, headers: PRIVATE });
	// `{ action: 'tag', tag, … }`: one tag changed from its page, applied to the file as it is now.
	const change = (body as Record<string, unknown>).action === 'tag' ? cleanTagChange(body) : null;
	if ((body as Record<string, unknown>).action === 'tag' && !change) return Response.json({ error: 'Name a tag.' }, { status: 400, headers: PRIVATE });
	// With `outline`, the tag's outline is saved too, in the same commit: one save and one rebuild for all its page changes.
	const outline = change && 'outline' in body ? cleanWrittenOutline((body as Record<string, unknown>).outline) : null;
	// What lines of words became. Sent back even when the save fails after, so the editor links them rather than asking again.
	let made: OutlineCandidate[] = [];
	try {
		const titles = cleanNewTitles((body as Record<string, unknown>).titles);
		const renamed = await retitle(env, config, titles);
		if ((body as Record<string, unknown>).action === 'series') {
			const { series, order, steps } = body as Record<string, unknown>;
			const given = (Array.isArray(series) ? series.slice(0, 500) : []).flatMap((one) => {
				const tag = tagName((one as Record<string, unknown> | null)?.tag);
				return tag ? [{ tag, entries: cleanWrittenOutline((one as Record<string, unknown>).entries) }] : [];
			});
			const read = await readTagTree(config);
			const taken = cleanTagSteps(steps);
			const names = takenNames(read, getAllTags(await getAllPosts()).keys(), taken);
			if (names.length) return Response.json({ error: `#${names[0]} is already a tag.` }, { status: 409, headers: PRIVATE });
			const before = takeSteps(read, taken);
			const renames = taken.some((step) => 'tag' in step && step.name);
			const spell = tagSpeller(before);
			const drafted = await draftSeries(env, given.map((one) => ({ ...one, tag: spell(one.tag) })));
			made = drafted.made;
			await renamed.drafts();
			const file = await tagOutlinesChange(config, (outlines) => withRenamedTags(withNewTitles(drafted.series.reduce((next, one) => setOutline(next, one.tag, one.entries, spell), outlines), titles), spell));
			const keys = Array.isArray(order) ? [...new Set(order.map((one) => tagKey(spell(tagName(one)))).filter(Boolean))] : null;
			const commit = await commitTagTree(config, keys ? { ...before, series: placesInOrder(before.series, keys) } : before, renames ? await taggedFiles() : [], undefined, [...renamed.files, ...(file ? [file] : [])]);
			// The tags changed, as saved, for their pages to show before the rebuild.
			const tags = [...new Set(taken.flatMap((step) => ('tag' in step ? [tagKey(spell(step.tag))] : [])))].flatMap((key) => {
				const entry = tagEntry(before, key);
				return entry ? [{ name: entry.name, html: entry.description ? renderContent(entry.description, 'markdown') : '', children: tagChildren(before, key).map((child) => child.name) }] : [];
			});
			return Response.json({ made, tags, commit: commit?.commit ?? null }, { headers: PRIVATE });
		}
		// Only a change to the tag itself writes it into the tree: an outline alone leaves a tag kept out of the file where it is.
		const before = change ? await readTagTree(config) : null;
		const tree = change && before ? (Object.keys(change).length > 1 ? editTag(before, change) : before) : cleanTagTree(body);
		const also = [...renamed.files];
		await renamed.drafts();
		if (change && outline) {
			// Kept under the tag as it is spelled after this save.
			const spell = tagSpeller(tree);
			const now = spell(change.name ?? change.tag);
			const drafted = await draftSeries(env, [{ tag: now, entries: outline }]);
			made = drafted.made;
			const file = await tagOutlinesChange(config, (outlines) => withRenamedTags(withNewTitles(setOutline(outlines, now, drafted.series[0].entries, spell), titles), spell));
			if (file) also.push(file);
		}
		const commit = await commitTagTree(config, tree, await taggedFiles(), undefined, also);
		if (change) {
			// The tag as saved, its description rendered, for its page to show before the rebuild.
			const entry = tagEntry(tree, tagKey(change.name ?? change.tag));
			return Response.json({ made, tag: entry ? { name: entry.name, html: entry.description ? renderContent(entry.description, 'markdown') : '' } : null, commit: commit?.commit ?? null, posts: commit?.posts ?? 0 }, { headers: PRIVATE });
		}
		return Response.json({ tree, commit: commit?.commit ?? null, posts: commit?.posts ?? 0 }, { headers: PRIVATE });
	} catch (cause) {
		console.error('Tag file commit error:', cause);
		if (cause instanceof ProtocolError && cause.status === 404) return Response.json({ error: cause.message, made }, { status: 404, headers: PRIVATE });
		return Response.json({ error: 'The tags weren’t saved. Try again in a moment.', made }, { status: 502, headers: PRIVATE });
	}
};

/** Every post the build holds with its tags, and the content repository's drafts, whose tags only GitHub knows. */
async function taggedFiles(): Promise<TaggedFile[]> {
	const posts = (await getAllPosts()).flatMap((post) => (post.filePath ? [{ path: post.filePath, tags: [post.category ?? []].flat() }] : []));
	const known = new Set(posts.map((post) => post.path));
	// A draft's tags aren't in the build's posts, so each counts as carrying every tag and is read to see.
	const drafts = bundledDraftPaths().filter((path) => !known.has(path)).map((path) => ({ path, tags: ['*'] }));
	return [...posts, ...drafts];
}
