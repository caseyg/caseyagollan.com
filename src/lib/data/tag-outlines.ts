// The tags' outlines when the site was built: the content repository's `pages/tags/outlines.md`,
// saved from a tag's page and the draft editors. Without one, no tag has an outline.

import { readTagOutlinesFile } from '$lib/tag-outline-file';

// Vite reads the file at build time; plain Bun (the tests) has no glob, and no file then.
let saved: Record<string, string> = {};
try {
	saved = import.meta.glob<string>('/content/pages/tags/outlines.md', { query: '?raw', import: 'default', eager: true });
} catch {
	saved = {};
}

export const TAG_OUTLINES = readTagOutlinesFile(Object.values(saved)[0] ?? '');
