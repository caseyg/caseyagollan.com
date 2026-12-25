import { isScalar, isSeq, parseDocument } from 'yaml';
import { tagKey, tagSpeller, type TagTree } from '../tag-tree';

const FRONT = /^(\uFEFF?---\r?\n)([\s\S]*?\r?\n)?(---(?:\r?\n|$))/;

/**
 * A post's Markdown with its tags renamed as `tree` says: a tag renamed or merged into another is
 * written as the tag it became, a tag left twice is kept once. Only the `category` line changes;
 * the rest of the front matter is written back as it was. Null when nothing changes.
 */
export function retagMarkdown(markdown: string, tree: TagTree): string | null {
	const match = markdown.match(FRONT);
	if (!match) return null;
	const doc = parseDocument(match[2] ?? '', { schema: 'core', uniqueKeys: true, keepSourceTokens: false });
	if (doc.errors.length) return null;
	const node = doc.get('category', true);
	const list = isSeq(node) ? node.items.map((item) => (isScalar(item) ? item.value : null)) : isScalar(node) ? [node.value] : [];
	if (!list.length || list.some((tag) => typeof tag !== 'string')) return null;
	const tags = list as string[];
	const spell = tagSpeller({ tags: [], hidden: [], renamed: tree.renamed });
	const seen = new Set<string>();
	const next: string[] = [];
	for (const tag of tags) {
		const now = tagKey(spell(tag)) === tagKey(tag) ? tag : renamedName(tree, spell(tag));
		if (seen.has(tagKey(now))) continue;
		seen.add(tagKey(now));
		next.push(now);
	}
	if (next.length === tags.length && next.every((tag, index) => tag === tags[index])) return null;
	if (isScalar(node) && next.length === 1) node.value = next[0];
	else doc.set('category', doc.createNode(next));
	return match[1] + doc.toString({ lineWidth: 0 }) + match[3] + markdown.slice(match[0].length);
}

/** The tag a rename ends at, written the way the tree writes it. */
function renamedName(tree: TagTree, name: string): string {
	return tree.tags.find((tag) => tagKey(tag.name) === tagKey(name))?.name ?? name;
}
