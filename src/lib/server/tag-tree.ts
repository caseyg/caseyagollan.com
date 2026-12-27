import { TAG_TREE } from '../data/tag-tree';
import { cleanTagTree, EMPTY_TAG_TREE, tagKey, tagSpeller, type TagTree, type TagUse } from '../tag-tree';
import { retagMarkdown } from './tag-retag';
import { readTagTreeFile, TAG_TREE_PATH, tagTreeFile } from '../tag-tree-file';
import { createGitHubStore } from './publishing/github';
import { bundledDraftPaths } from './bundled-drafts';
import { listContentDrafts } from './publishing/content-drafts';
import type { composerContext } from './publishing/composer-route';

type Config = Parameters<typeof createGitHubStore>[0];
type Fetcher = Parameters<typeof createGitHubStore>[1];

/** The tag file as the content repository has it now, which a save from the editor may have changed since the build; the build's copy if GitHub can't be read. */
export async function readTagTree(config: Config | null | undefined, fetcher?: Fetcher): Promise<TagTree> {
	if (!config) return TAG_TREE;
	try {
		const file = await createGitHubStore(config, fetcher).read(TAG_TREE_PATH);
		return file ? readTagTreeFile(file.content) : TAG_TREE;
	} catch (cause) {
		console.error('Tag file read error:', cause);
		return TAG_TREE;
	}
}

/** Where posts live in the content repository: a folder, then a dated file name. */
const POST_PATH = /^[a-z-]+\/\d{4}-\d{2}-\d{2}-[^/]+\.md$/;

/** A post the build holds: its path in the content repository and its tags as the build spelled them (`*` for a file whose tags aren't known, read to see). */
export type TaggedFile = { path: string; tags: string[] };

/**
 * Commits the tree to the content repository, which the site is next built from. A tag renamed or
 * merged since the last save is also renamed in the posts (and content drafts) that carry it, in
 * the same commit, so one rebuild carries both. `also` are other files saved with it (a tag's
 * outline, changed on its page along with the tag; posts renamed in it), in that commit too. Answers the commit and how
 * many posts changed, or null when nothing changed.
 */
export async function commitTagTree(config: Config, tree: TagTree, files: TaggedFile[] = [], fetcher?: Fetcher, also: { path: string; content: string }[] = []): Promise<{ commit: string; posts: number } | null> {
	const store = createGitHubStore(config, fetcher);
	const current = await store.read(TAG_TREE_PATH);
	const before = current ? readTagTreeFile(current.content) : EMPTY_TAG_TREE;
	// An editor opened before series could be arranged knows nothing of them: they stay as they are.
	const clean = cleanTagTree({ ...tree, series: tree.series ?? before.series });
	const markdown = tagTreeFile(clean);
	// Old names newly renamed, and the tags they became: a post carrying either may need rewriting.
	const fresh = Object.entries(clean.renamed).filter(([old, now]) => before.renamed[old] !== now);
	const touched = new Set(fresh.flatMap(([old, now]) => [old, tagKey(now)]));
	const candidates = touched.size ? files.filter((file) => file.tags.some((tag) => tag === '*' || touched.has(tagKey(tag)))).map((file) => file.path).filter((path) => POST_PATH.test(path)) : [];
	const posts = candidates.length ? await retagged(store, candidates, clean, new Map(also.map((file) => [file.path, file.content]))) : [];
	if (!posts.length && !also.length) {
		if (current?.content === markdown) return null;
		const { commit } = await store.write(TAG_TREE_PATH, markdown, { ...(current ? { sha: current.sha } : {}), message: 'Update tags' });
		return { commit, posts: 0 };
	}
	// One commit holds at most 200 files; a larger rename goes in several, the tag file in the first.
	const batches: { path: string; content: string }[][] = [];
	const all = [...(current?.content === markdown ? [] : [{ path: TAG_TREE_PATH, content: markdown }]), ...also.filter((file) => !posts.some((post) => post.path === file.path)), ...posts];
	for (let at = 0; at < all.length; at += 200) batches.push(all.slice(at, at + 200));
	let commit = '';
	for (const files of batches) {
		({ commit } = await store.writeMany(files, { expectedHead: await store.head(), message: 'Update tags', ...(posts.length ? { body: `Renamed tags in ${posts.length} ${posts.length === 1 ? 'post' : 'posts'}.` } : {}) }));
	}
	return { commit, posts: posts.length };
}

/** The files among `paths` whose tags the tree renames, rewritten; one already changed for the same commit (`changed`) as it is there. */
async function retagged(store: ReturnType<typeof createGitHubStore>, paths: string[], tree: TagTree, changed: Map<string, string>) {
	const files: { path: string; content: string }[] = [];
	for (let at = 0; at < paths.length; at += 100) {
		for (const file of await store.readMany(paths.slice(at, at + 100))) {
			const content = retagMarkdown(changed.get(file.path) ?? file.content, tree);
			if (content !== null) files.push({ path: file.path, content });
		}
	}
	return files;
}

/**
 * How many posts and drafts carry each tag, by lower-case tag, spelled as `tree` spells them, so
 * a rename made since the build already counts under its new name. Also gives each tag's spelling.
 */
export function tagUses(tree: TagTree, published: Map<string, number>, drafts: (string[] | undefined)[]): { uses: Record<string, TagUse>; names: Record<string, string> } {
	const spell = tagSpeller(tree);
	const uses: Record<string, TagUse> = {};
	const names: Record<string, string> = {};
	const add = (raw: string, field: keyof TagUse, count: number) => {
		const name = spell(raw);
		const key = tagKey(name);
		if (!key) return;
		names[key] ??= name;
		(uses[key] ??= { posts: 0, drafts: 0 })[field] += count;
	};
	for (const [tag, count] of published) add(tag, 'posts', count);
	for (const tags of drafts) for (const tag of new Set((tags ?? []).map((one) => one.toLowerCase()))) add(tag, 'drafts', 1);
	return { uses, names };
}

/** Each draft's tags, wherever it is kept: the drafts hub or repository, and the content repository. For the owner only. */
export async function ownerDraftTags(context: NonNullable<Awaited<ReturnType<typeof composerContext>>>): Promise<(string[] | undefined)[]> {
	const [composer, content] = await Promise.all([
		context.drafts ? context.drafts.list().catch(() => []) : Promise.resolve([]),
		listContentDrafts(context.config, fetch, bundledDraftPaths()).then(({ drafts }) => drafts, () => [])
	]);
	return [...composer.map((draft) => draft.tags), ...content.map((draft) => draft.tags)];
}
