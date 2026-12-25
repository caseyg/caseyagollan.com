import type { RequestHandler } from './$types';
import { cleanTagTree } from '$lib/tag-tree';
import { commitTagTree, ownerDraftTags, tagUses, type TaggedFile } from '$lib/server/tag-tree';
import { composerContext } from '$lib/server/publishing/composer-route';
import { getAllTags } from '$lib/posts';
import { TAG_TREE } from '$lib/data/tag-tree';
import { getAllPosts } from '$lib/posts';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { ProtocolError } from '$lib/server/publishing/auth';
import { publishingConfig } from '$lib/server/publishing/config';
import { editorSession, validateEditorSubmission } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/**
 * Saves how the tags are organized: owner only, with the session's CSRF token. The tree is
 * committed to the content repository as `pages/tags/tags.md`, and the rebuild that follows
 * carries it to every page.
 */
/**
 * How many posts and drafts carry each tag, drafts kept anywhere counted, for the signed-in owner's
 * view of the prerendered tag pages. Visitors get 401: whose drafts carry what stays the owner's.
 */
export const GET: RequestHandler = async ({ request, platform }) => {
	const context = await composerContext(request, platform?.env).catch(() => null);
	if (!context) return Response.json({ error: 'Sign in to see drafts.' }, { status: 401, headers: PRIVATE });
	const { uses } = tagUses(TAG_TREE, getAllTags(await getAllPosts()), await ownerDraftTags(context));
	return Response.json({ uses }, { headers: PRIVATE });
};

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
	const tree = cleanTagTree(body);
	const config = publishingConfig(env ?? {});
	if (!config) return Response.json({ error: 'The tags can’t be saved here.' }, { status: 503, headers: PRIVATE });
	try {
		const commit = await commitTagTree(config, tree, await taggedFiles());
		return Response.json({ tree, commit: commit?.commit ?? null, posts: commit?.posts ?? 0 }, { headers: PRIVATE });
	} catch (cause) {
		console.error('Tag file commit error:', cause);
		return Response.json({ error: 'The tags weren’t saved. Try again in a moment.' }, { status: 502, headers: PRIVATE });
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
