import { TAG_TREE } from '../data/tag-tree';
import { tagKey, tagSpeller, type TagTree } from '../tag-tree';

/** Where an old tag's address (`/tags/old/…`) goes once the tag was renamed, or undefined. */
export function renamedTagPath(pathname: string, tree: TagTree = TAG_TREE): string | undefined {
	const match = /^\/tags\/([^/]+)(\/.*)?$/.exec(pathname);
	if (!match) return;
	let tag: string;
	try {
		tag = decodeURIComponent(match[1]).toLowerCase();
	} catch {
		return;
	}
	if (!tree.renamed[tag]) return;
	const now = tagKey(tagSpeller(tree)(tag));
	if (!now || now === tag) return;
	return `/tags/${encodeURIComponent(now)}${match[2] ?? '/'}`;
}
