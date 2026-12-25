import { parse } from 'yaml';
import { tagKey, tagSpeller, type TagTree } from '../tag-tree';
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

let draftTags: Map<string, number> | undefined;

/**
 * How many of the content repository's drafts carry each tag, by lower-case tag, as the build found
 * them. The repository is public, so these counts may show on public pages.
 */
export function bundledDraftTags(): Map<string, number> {
	if (draftTags) return draftTags;
	draftTags = new Map();
	const files = contentFiles();
	for (const path of bundledDraftPaths()) {
		const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(files[`/content/${path}`] ?? '')?.[1] ?? '';
		let category: unknown;
		try {
			category = (parse(front) as Record<string, unknown> | null)?.category;
		} catch {
			continue;
		}
		const tags = new Set([category].flat().filter((tag): tag is string => typeof tag === 'string').map((tag) => tag.toLowerCase()));
		for (const tag of tags) draftTags.set(tag, (draftTags.get(tag) ?? 0) + 1);
	}
	return draftTags;
}

/** The content repository's drafts per tag, keyed as the tree spells tags, so a renamed tag counts under its new name. */
export function draftCounts(tree: TagTree): Map<string, number> {
	const spell = tagSpeller(tree);
	const counts = new Map<string, number>();
	for (const [tag, count] of bundledDraftTags()) {
		const key = tagKey(spell(tag));
		counts.set(key, (counts.get(key) ?? 0) + count);
	}
	return counts;
}
