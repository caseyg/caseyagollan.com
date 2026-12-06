import { marked } from 'marked';

/**
 * A figure's caption is one line of HTML inside the post's Markdown, where Markdown is not read.
 * This reads the inline Markdown written in it (links, emphasis, code, bare addresses) into HTML and
 * leaves the HTML it already holds alone, so a caption can be written either way.
 */
export function captionMarkdown(caption: string): string {
	if (!/[[*_`~]|https?:\/\//.test(caption)) return caption;
	return (marked.parseInline(caption, { async: false, gfm: true, breaks: false }) as string).trim();
}
