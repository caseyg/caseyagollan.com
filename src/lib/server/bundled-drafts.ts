/** The content the site was built from, read once. Outside Vite (bun test) there is none. */
function contentFiles(): Record<string, string> {
	try {
		return import.meta.glob<string>('/content/*/*.md', { query: '?raw', import: 'default', eager: true });
	} catch {
		return {};
	}
}

let draftPaths: string[] | undefined;

/**
 * Content paths (`notes/2026-11-25-slug.md`) whose front matter marks them a draft, as the build
 * found them. Every commit to the content repository rebuilds the site, so this follows it; the
 * publishing code reads each again from GitHub before listing it.
 */
export function bundledDraftPaths(): string[] {
	return (draftPaths ??= Object.entries(contentFiles()).flatMap(([path, markdown]) => {
		const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(markdown)?.[1] ?? '';
		return /^(?:draft:\s*true|post-status:\s*['"]?draft['"]?)\s*$/m.test(front) ? [path.replace(/^\/content\//, '')] : [];
	}));
}
