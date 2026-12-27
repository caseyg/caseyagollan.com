import { parse, stringify } from 'yaml';
import { cleanTagTree, EMPTY_TAG_TREE, MAX_TAG_DEPTH, type TagTree } from './tag-tree';

/**
 * The tag tree as the Markdown file the content repository keeps (`pages/tags/tags.md`): each tag a
 * heading, one `#` deeper for each level it sits under, its description the Markdown beneath it;
 * which tags stay out of the menus, which old names were renamed and how the series are arranged go
 * in the front matter. Not for
 * the browser (it brings a YAML parser): the build and the server read and write it.
 *
 * ```markdown
 * ---
 * hidden:
 *   - g9x
 * renamed:
 *   micro-pub: Micropub
 * series:
 *   shown:
 *     - indieweb
 *   more:
 *     - e-ink
 * ---
 *
 * # IndieWeb
 *
 * Building my own corner of the web.
 *
 * ## Micropub
 * ```
 */
export const TAG_TREE_PATH = 'pages/tags/tags.md';

export function tagTreeFile(tree: TagTree): string {
	const clean = cleanTagTree(tree);
	const front: Record<string, unknown> = {};
	if (clean.hidden.length) front.hidden = clean.hidden;
	if (Object.keys(clean.renamed).length) front.renamed = clean.renamed;
	const series = Object.entries(clean.series ?? {}).filter(([, keys]) => keys.length);
	if (series.length) front.series = Object.fromEntries(series);
	const head = Object.keys(front).length ? `---\n${stringify(front, { lineWidth: 0 })}---\n\n` : '';
	const body = clean.tags
		.map((tag) => {
			// A line in a description that would read as a heading is kept as text.
			const description = tag.description.replace(/^(\s{0,3})#/gm, '$1\\#');
			return `${'#'.repeat(tag.depth + 1)} ${tag.name}\n${description ? `\n${description}\n` : ''}`;
		})
		.join('\n');
	return `${head}${body}`.trimEnd() + '\n';
}

export function parseTagTreeFile(text: string): TagTree {
	const normal = text.replace(/\r\n?/g, '\n');
	const match = /^---\n([\s\S]*?)\n---\n?([\s\S]*)$/.exec(normal);
	let front: Record<string, unknown> = {};
	if (match) {
		try {
			front = (parse(match[1]) as Record<string, unknown> | null) ?? {};
		} catch {
			front = {};
		}
	}
	const body = match ? match[2] : normal;
	const tags: { name: string; depth: number; description: string }[] = [];
	let fence = false;
	let lines: string[] = [];
	const close = () => {
		if (tags.length) tags[tags.length - 1].description = lines.join('\n').replace(/^(\s{0,3})\\#/gm, '$1#').trim();
		lines = [];
	};
	for (const line of body.split('\n')) {
		if (/^\s{0,3}(```|~~~)/.test(line)) fence = !fence;
		const heading = fence ? null : /^(#{1,6})[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
		if (heading) {
			close();
			tags.push({ name: heading[2], depth: Math.min(heading[1].length - 1, MAX_TAG_DEPTH), description: '' });
		} else lines.push(line);
	}
	close();
	return cleanTagTree({ tags, hidden: front.hidden, renamed: front.renamed, series: front.series });
}

/** The file read safely: an unreadable one counts as no organizing at all. */
export function readTagTreeFile(text: string | undefined | null): TagTree {
	if (!text) return EMPTY_TAG_TREE;
	try {
		return parseTagTreeFile(text);
	} catch {
		return EMPTY_TAG_TREE;
	}
}
