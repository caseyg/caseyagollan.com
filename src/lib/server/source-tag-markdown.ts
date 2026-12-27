import { isScalar, isSeq, parseDocument } from 'yaml';
import { withSourceTags } from '../source-tag';

const FRONT = /^(\uFEFF?---\r?\n)([\s\S]*?\r?\n)(---(?:\r?\n|$))/;

/**
 * An imported post's Markdown with its source tags in `category`. Only that property's lines are
 * written; every other byte of the file stays. Null when it isn't an import or already has them.
 */
export function tagSource(markdown: string): string | null {
	const match = markdown.match(FRONT);
	if (!match) return null;
	const doc = parseDocument(match[2], { schema: 'core', uniqueKeys: true });
	if (doc.errors.length) return null;
	const data = doc.toJS({ maxAliasCount: 0 }) ?? {};
	const node = doc.get('category', true);
	const tags = isSeq(node) ? node.items.map((item) => (isScalar(item) ? item.value : null)) : isScalar(node) && node.value !== null ? [node.value] : [];
	if (tags.some((tag) => typeof tag !== 'string')) return null;
	const next = withSourceTags(tags as string[], data['pesos-source']);
	if (next.length === tags.length) return null;
	const only = parseDocument('');
	only.set('category', only.createNode(next));
	const lines = only.toString({ lineWidth: 0 });
	const old = match[2].match(/^category:.*\r?\n(?:[ \t]*-[ \t].*\r?\n|[ \t]+.*\r?\n)*/m);
	const front = old ? match[2].slice(0, old.index) + lines + match[2].slice(old.index! + old[0].length) : match[2] + lines;
	return match[1] + front + match[3] + markdown.slice(match[0].length);
}
