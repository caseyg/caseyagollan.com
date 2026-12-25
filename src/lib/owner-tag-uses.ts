import { ownerSignedIn } from './owner';
import type { TagUse } from './tag-tree';

/**
 * For the signed-in owner, how many posts and drafts carry each tag, drafts kept anywhere counted
 * (`GET /api/tags`); null for anyone else. Prerendered tag pages ask once they have loaded.
 */
export async function ownerTagUses(): Promise<Record<string, TagUse> | null> {
	if (!(await ownerSignedIn())) return null;
	try {
		const response = await fetch('/api/tags', { credentials: 'same-origin' });
		if (!response.ok) return null;
		return ((await response.json()) as { uses?: Record<string, TagUse> }).uses ?? null;
	} catch {
		return null;
	}
}

/** Drafts under each row of an outline (its own and those of the rows nested after it), by row. */
export function outlineDrafts(rows: { key?: string; depth: number }[], uses: Record<string, TagUse>): number[] {
	return rows.map((row, index) => {
		let sum = uses[row.key ?? '']?.drafts ?? 0;
		for (let next = index + 1; next < rows.length && rows[next].depth > row.depth; next++) sum += uses[rows[next].key ?? '']?.drafts ?? 0;
		return sum;
	});
}
