import { TAG_TREE } from '../data/tag-tree';
import { cleanTagTree, tagKey, tagSpeller, type TagTree, type TagUse } from '../tag-tree';
import { readTagTreeFile, TAG_TREE_PATH, tagTreeFile } from '../tag-tree-file';
import { createGitHubStore } from './publishing/github';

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

/** Commits the tree to the content repository, which the site is next built from. Answers the commit, or null when nothing changed. */
export async function commitTagTree(config: Config, tree: TagTree, fetcher?: Fetcher): Promise<string | null> {
	const store = createGitHubStore(config, fetcher);
	const markdown = tagTreeFile(cleanTagTree(tree));
	const current = await store.read(TAG_TREE_PATH);
	if (current?.content === markdown) return null;
	const { commit } = await store.write(TAG_TREE_PATH, markdown, { ...(current ? { sha: current.sha } : {}), message: 'Update tags' });
	return commit;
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
