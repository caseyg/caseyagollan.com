import { cleanTagTree, type TagTree } from './tag-tree';

/** With `?owner=demo` off production, the tree as changed in this browser. */
export const DEMO_TAGS_KEY = 'tags-demo';
/** This browser's copy of a tree not yet saved, or saved so lately that GitHub, or the site, may still have the one before. */
export const KEPT_TAGS_KEY = 'tags-kept';
const KEPT_FOR = 15 * 60_000;

/** The demo's tree, when it was changed here. */
export function demoTags(): TagTree | null {
	try {
		const kept = localStorage.getItem(DEMO_TAGS_KEY);
		return kept ? cleanTagTree(JSON.parse(kept)) : null;
	} catch {
		return null;
	}
}

/** The kept tree, as it was written, when it is recent. */
export function keptTags(): { tree: TagTree; written: string } | null {
	try {
		const kept = JSON.parse(localStorage.getItem(KEPT_TAGS_KEY) ?? 'null') as { tree: string; at: number } | null;
		if (!kept || Date.now() - kept.at > KEPT_FOR) return null;
		return { tree: cleanTagTree(JSON.parse(kept.tree)), written: kept.tree };
	} catch {
		return null;
	}
}
