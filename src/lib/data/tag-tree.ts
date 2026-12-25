// The tags as Casey organized them when the site was built: the content repository's
// `pages/tags/tags.md`, saved from `/tags/edit`. Without one, no tag is organized.

import { readTagTreeFile } from '$lib/tag-tree-file';

// Vite reads the file at build time; plain Bun (the tests) has no glob, and no file then.
let saved: Record<string, string> = {};
try {
	saved = import.meta.glob<string>('/content/pages/tags/tags.md', { query: '?raw', import: 'default', eager: true });
} catch {
	saved = {};
}

/** The tag file this build was made with, or '' when there is none. */
export const TAG_TREE_MARKDOWN: string = Object.values(saved)[0] ?? '';

export const TAG_TREE = readTagTreeFile(TAG_TREE_MARKDOWN);
