import { parse, stringify } from 'yaml';
import { cleanAbout, type HomeAbout } from './home-about';

/**
 * The homepage's sections and h-card as one Markdown file, the form the content repository keeps:
 * the bio and links as front matter, then each section under its heading. Not for the browser
 * (it brings a YAML parser): the build and the server read and write it.
 */
export function aboutFile(about: HomeAbout): string {
	const front = stringify({ bio: about.bio, links: about.links }, { lineWidth: 0 });
	return `---\n${front}---\n\n## Currently\n\n${about.currently}\n\n## Exploring\n\n${about.exploring}\n`;
}

export function parseAboutFile(text: string): HomeAbout | null {
	const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(text.replace(/\r\n?/g, '\n'));
	if (!match) return null;
	const body = /^## Currently[ \t]*\n([\s\S]*?)\n## Exploring[ \t]*\n([\s\S]*)$/m.exec(match[2]);
	if (!body) return null;
	try {
		const front = parse(match[1]) as Record<string, unknown> | null;
		return cleanAbout({ bio: front?.bio, links: front?.links, currently: body[1], exploring: body[2] });
	} catch {
		return null;
	}
}
