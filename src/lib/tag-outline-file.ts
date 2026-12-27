import { cleanOutlines, type TagOutline } from './tag-outline';

/**
 * The tags' outlines as the Markdown file the content repository keeps (`pages/tags/outlines.md`):
 * each tag a heading, its outline a nested list of links under it. A post or tag page links to its
 * address; a draft not yet published links to `draft:<id>` and shows its working title.
 *
 * ```markdown
 * # Making a website
 *
 * - [Why I left Squarespace](/2026/12/01/why-i-left/)
 *   - [What I miss](draft:2f6c1a9e-…)
 * - [#indieweb](/tags/indieweb/)
 * - [Owning the words](/2026/11/02/owning-the-words/ "related")
 * ```
 *
 * A line titled `"related"` is linked from the series without being part of it.
 */
export const TAG_OUTLINES_PATH = 'pages/tags/outlines.md';

const escape = (text: string) => text.replace(/[\\[\]]/g, (mark) => `\\${mark}`);
const unescape = (text: string) => text.replace(/\\([\\[\]])/g, '$1');

export function tagOutlinesFile(outlines: TagOutline[]): string {
	return (
		cleanOutlines(outlines)
			.map(({ tag, entries }) => `# ${tag}\n\n${entries.map((entry) => `${'  '.repeat(entry.depth)}- [${escape(entry.title)}](${entry.ref}${entry.related ? ' "related"' : ''})`).join('\n')}\n`)
			.join('\n')
			.trimEnd() + '\n'
	);
}

export function parseTagOutlinesFile(text: string): TagOutline[] {
	const outlines: { tag: string; entries: { ref: string; title: string; depth: number; related?: boolean }[] }[] = [];
	for (const line of text.replace(/\r\n?/g, '\n').split('\n')) {
		const heading = /^#{1,6}[ \t]+(.+?)[ \t]*#*[ \t]*$/.exec(line);
		if (heading) {
			outlines.push({ tag: heading[1], entries: [] });
			continue;
		}
		const item = /^([ \t]*)[-*+][ \t]+\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)(?:[ \t]+"([^"]*)")?\)[ \t]*$/.exec(line);
		if (!item || !outlines.length) continue;
		const indent = item[1].replace(/\t/g, '  ').length;
		outlines[outlines.length - 1].entries.push({ ref: item[3], title: unescape(item[2]), depth: Math.floor(indent / 2), ...(item[4]?.trim().toLowerCase() === 'related' ? { related: true } : {}) });
	}
	return cleanOutlines(outlines);
}

/** The file read safely: an unreadable one counts as no outlines. */
export function readTagOutlinesFile(text: string | undefined | null): TagOutline[] {
	if (!text) return [];
	try {
		return parseTagOutlinesFile(text);
	} catch {
		return [];
	}
}
