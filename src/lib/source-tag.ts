/**
 * The tag that says where an imported post came from: `#arena`, `#bluesky`, `#mastodon`, `#twitter`,
 * `#tumblr`. It is written into the post's `category` when the post is imported (Casey, 2026-12-27),
 * read from its `pesos-source` record ids.
 */
const SOURCES: [prefix: string, tag: string][] = [
	['at://', 'bluesky'],
	['mastodon:', 'mastodon'],
	['twitter:', 'twitter'],
	['arena:', 'arena'],
	['tumblr:', 'tumblr']
];

/** The tag for one `pesos-source` id. */
export const sourceTag = (id: unknown): string | undefined => (typeof id === 'string' ? SOURCES.find(([prefix]) => id.startsWith(prefix))?.[1] : undefined);

/** The tags for a post's `pesos-source` ids, each once: a post imported from two networks has both. */
export const sourceTags = (ids: unknown): string[] => [...new Set([ids].flat().flatMap((id) => sourceTag(id) ?? []))];

/** A post's own tags, then its source tags, none twice in any case. */
export function withSourceTags(tags: string[], ids: unknown): string[] {
	const has = new Set(tags.map((tag) => tag.toLowerCase()));
	return [...tags, ...sourceTags(ids).filter((tag) => !has.has(tag))];
}

/**
 * A post's `category` without its source tags, as it was before it was tagged with them: undefined
 * when nothing else is left. Delivery compares posts by this, so that a source tag is never an edit
 * that sends the post's Webmentions again.
 */
export function withoutSourceTags(category: string | string[] | undefined, ids: unknown): string | string[] | undefined {
	const tags = new Set(sourceTags(ids));
	if (!tags.size || category === undefined || category === null) return category;
	if (!Array.isArray(category)) return tags.has(category) ? undefined : category;
	const rest = category.filter((tag) => !tags.has(tag));
	return rest.length === category.length ? category : rest.length ? rest : undefined;
}
