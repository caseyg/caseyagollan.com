/** What decides whether a tag needs a line of its own on /tags. */
export interface RunTag {
	/** Posts under it. */
	count: number;
	drafts?: number;
	summary?: string;
	series?: unknown;
	children: unknown[];
}

/** A tag with little to say: one post or none, no drafts to count, no description, no series, nothing under it. */
const small = (tag: RunTag) => tag.count <= 1 && !tag.drafts && !tag.summary && !tag.series && !tag.children.length;

/**
 * Sibling tags in their own order, grouped into lines: small tags next to each other share one,
 * every other tag has its own. A small tag on its own is an ordinary line.
 */
export function tagRuns<T extends RunTag>(tags: T[]): T[][] {
	const runs: T[][] = [];
	let open = false;
	for (const tag of tags) {
		const fits = small(tag);
		if (fits && open) runs[runs.length - 1].push(tag);
		else runs.push([tag]);
		open = fits;
	}
	return runs;
}
