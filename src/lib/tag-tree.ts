import { cleanSeriesPlaces, renameInPlaces, type SeriesPlaces } from './series-places';
import { cleanTag } from './tag-list';

/**
 * How Casey organizes the site's tags: which tag sits under which, what each is about, which stay
 * out of the menus, and which old names now mean another tag. Kept in the content repository as
 * one Markdown file (`tag-tree-file.ts`); this module is the shape and the rules, safe anywhere.
 */
export interface TagEntry {
	/** The tag as written, which is how the site spells it everywhere. */
	name: string;
	/** How deep it sits, from 0 at the top. */
	depth: number;
	/** Markdown shown on the tag's page. */
	description: string;
}

export interface TagTree {
	/** Every organized tag in reading order: a tag's children follow it, one level deeper. */
	tags: TagEntry[];
	/** Lower-case tags kept out of the Posts menu and tag lists. Their pages stay. */
	hidden: string[];
	/** Old lower-case names and the tag each now means, so posts still written the old way join it. */
	renamed: Record<string, string>;
	/** The series' order and which are folded or hidden; left out until Casey arranges them. */
	series?: SeriesPlaces;
}

/** Six levels, as many as Markdown headings have. */
export const MAX_TAG_DEPTH = 5;
const MAX_DESCRIPTION = 8000;
const MAX_TAGS = 2000;

export const EMPTY_TAG_TREE: TagTree = { tags: [], hidden: [], renamed: {} };

/** A tag's identity: what its address is made of. */
export const tagKey = (name: string) => cleanTag(name).toLowerCase();

/** A tag name fit to keep: no leading #, no line breaks, no commas (which separate tags), not too long. */
export function tagName(value: unknown): string {
	if (typeof value !== 'string') return '';
	return cleanTag(value.replace(/[\r\n,]+/g, ' ').replace(/\s+/g, ' ')).slice(0, 100);
}

/** A tree from anywhere (a request, a saved file), made safe: one row per tag, depths that nest, known fields only. */
export function cleanTagTree(value: unknown): TagTree {
	const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
	const tags: TagEntry[] = [];
	const seen = new Set<string>();
	for (const row of Array.isArray(raw.tags) ? raw.tags.slice(0, MAX_TAGS) : []) {
		const item = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
		const name = tagName(item.name);
		const key = tagKey(name);
		if (!key || seen.has(key)) continue;
		seen.add(key);
		const wanted = Number.isInteger(item.depth) ? (item.depth as number) : 0;
		const deepest = tags.length ? Math.min(tags[tags.length - 1].depth + 1, MAX_TAG_DEPTH) : 0;
		const description = typeof item.description === 'string' ? item.description.replace(/\r\n?/g, '\n').trim().slice(0, MAX_DESCRIPTION) : '';
		tags.push({ name, depth: Math.max(0, Math.min(wanted, deepest)), description });
	}
	const hidden = [...new Set((Array.isArray(raw.hidden) ? raw.hidden : []).map((tag) => tagKey(tagName(tag))).filter(Boolean))].sort();
	const renamed: Record<string, string> = {};
	const from = raw.renamed && typeof raw.renamed === 'object' && !Array.isArray(raw.renamed) ? (raw.renamed as Record<string, unknown>) : {};
	for (const [old, now] of Object.entries(from)) {
		const oldKey = tagKey(tagName(old));
		const name = tagName(now);
		if (oldKey && name && tagKey(name) !== oldKey) renamed[oldKey] = name;
	}
	const series = cleanSeriesPlaces(raw.series);
	return { tags, hidden, renamed: sortedRecord(renamed), ...(series ? { series } : {}) };
}

const sortedRecord = (record: Record<string, string>) => Object.fromEntries(Object.entries(record).sort(([a], [b]) => a.localeCompare(b)));

/**
 * How the site writes a tag given the tree: an old name becomes the tag it was renamed to, and an
 * organized tag takes the tree's spelling. Anything else is left as written.
 */
export function tagSpeller(tree: TagTree): (name: string) => string {
	const spelled = new Map(tree.tags.map((tag) => [tagKey(tag.name), tag.name]));
	if (!spelled.size && !Object.keys(tree.renamed).length) return (name) => name;
	return (name) => {
		let current = name;
		// Renames can chain (a → b, then b → c); a loop someone wrote by hand stops after a few steps.
		for (let step = 0; step < 10; step++) {
			const next = tree.renamed[tagKey(current)];
			if (!next) break;
			current = next;
		}
		return spelled.get(tagKey(current)) ?? current;
	};
}

/** Where a tag sits in the tree, or -1. */
export const tagIndex = (tree: TagTree, key: string) => tree.tags.findIndex((tag) => tagKey(tag.name) === key);

/** The index past the last row under `tags[index]`. */
export function subtreeEnd(tags: readonly TagEntry[], index: number): number {
	let end = index + 1;
	while (end < tags.length && tags[end].depth > tags[index].depth) end++;
	return end;
}

/** The tag a tag sits under, or undefined at the top or when it isn't organized. */
export function tagParent(tree: TagTree, key: string): TagEntry | undefined {
	const index = tagIndex(tree, key);
	if (index < 1) return;
	const depth = tree.tags[index].depth;
	for (let i = index - 1; i >= 0; i--) if (tree.tags[i].depth < depth) return tree.tags[i];
}

/** From the top of the tree down to the tag's parent. */
export function tagAncestors(tree: TagTree, key: string): TagEntry[] {
	const out: TagEntry[] = [];
	for (let parent = tagParent(tree, key); parent; parent = tagParent(tree, tagKey(parent.name))) out.unshift(parent);
	return out;
}

/** The tags directly under a tag. */
export function tagChildren(tree: TagTree, key: string): TagEntry[] {
	const index = tagIndex(tree, key);
	if (index < 0) return [];
	const depth = tree.tags[index].depth;
	return tree.tags.slice(index + 1, subtreeEnd(tree.tags, index)).filter((tag) => tag.depth === depth + 1);
}

/** Every tag under a tag, at any depth. */
export function tagDescendants(tree: TagTree, key: string): TagEntry[] {
	const index = tagIndex(tree, key);
	return index < 0 ? [] : tree.tags.slice(index + 1, subtreeEnd(tree.tags, index));
}

/**
 * The tag whose page a set of lower-case tags stands for: the one that, with every tag under it,
 * makes up exactly that set. A parent tag's older pages and its "by Casey" view choose tags this way.
 */
export function subtreeTag(tree: TagTree, keys: readonly string[]): string | undefined {
	const chosen = new Set(keys);
	return keys.find((key) => {
		const under = tagDescendants(tree, key).map((one) => tagKey(one.name));
		return under.length + 1 === chosen.size && under.every((one) => chosen.has(one));
	});
}

/** The tag with its description, when the tree has it. */
export function tagEntry(tree: TagTree, key: string): TagEntry | undefined {
	return tree.tags[tagIndex(tree, key)];
}

/**
 * The tree with `from` renamed to `to`. A change of case only respells it. A new name moves the
 * tag; a name the tree already has merges the two, the old one's children joining the other's and
 * its description kept only where the other had none. Either way the old name is remembered, so
 * posts that still carry it count under the new one.
 */
export function renameTag(tree: TagTree, from: string, to: string): TagTree {
	const name = tagName(to);
	const fromKey = tagKey(from), toKey = tagKey(name);
	const index = tagIndex(tree, fromKey);
	if (!name || index < 0) return tree;
	const tags = tree.tags.map((tag) => ({ ...tag }));
	if (fromKey === toKey) {
		tags[index].name = name;
		return { ...tree, tags };
	}
	const renamed: Record<string, string> = {};
	for (const [old, now] of Object.entries(tree.renamed)) {
		if (old === toKey) continue; // Going back to an old name makes it a name again.
		renamed[old] = tagKey(now) === fromKey ? name : now;
	}
	renamed[fromKey] = name;
	const hidden = tree.hidden.includes(fromKey) && !tree.hidden.includes(toKey) ? [...tree.hidden.filter((key) => key !== fromKey), toKey] : tree.hidden.filter((key) => key !== fromKey);
	const series = renameInPlaces(tree.series, fromKey, toKey);
	const target = tagIndex(tree, toKey);
	if (target < 0) {
		tags[index].name = name;
		return cleanTagTree({ tags, hidden, renamed, series });
	}
	// Merging: the old tag's rows leave, its children go to the end of the other's subtree.
	const end = subtreeEnd(tags, index);
	const old = tags[index];
	const children = tags.slice(index + 1, end);
	const rest = [...tags.slice(0, index), ...tags.slice(end)];
	const at = rest.findIndex((tag) => tagKey(tag.name) === toKey);
	if (!rest[at].description && old.description) rest[at].description = old.description;
	const shift = rest[at].depth + 1 - (old.depth + 1);
	const moved = children.map((tag) => ({ ...tag, depth: tag.depth + shift }));
	const after = subtreeEnd(rest, at);
	return cleanTagTree({ tags: [...rest.slice(0, after), ...moved, ...rest.slice(after)], hidden, renamed, series });
}

/** The tree with a tag and the tags under it taken out; the children move up to where it was. */
export function removeTag(tree: TagTree, key: string): TagTree {
	const index = tagIndex(tree, key);
	if (index < 0) return tree;
	const end = subtreeEnd(tree.tags, index);
	const children = tree.tags.slice(index + 1, end).map((tag) => ({ ...tag, depth: tag.depth - 1 }));
	return cleanTagTree({ ...tree, tags: [...tree.tags.slice(0, index), ...children, ...tree.tags.slice(end)], hidden: tree.hidden.filter((one) => one !== key) });
}

/** The tree with a tag shown or kept out of the menus. */
export function setTagHidden(tree: TagTree, key: string, hidden: boolean): TagTree {
	const rest = tree.hidden.filter((one) => one !== key);
	return { ...tree, hidden: hidden ? [...rest, key].sort() : rest };
}

/** Lower-case keys of hidden tags, as a set for quick checks. */
export const hiddenTags = (tree: TagTree) => new Set(tree.hidden);

/** A tag in a list that nests by how many tags each sits under. */
export interface NestedTag {
	name: string;
	level: number;
}

/** These tags in the tree's order with every tag over them, as they nest; those the tree doesn't have come last, at the top level. */
export function tagsOver(tree: TagTree, names: readonly string[]): NestedTag[] {
	const wanted = new Set(names.map(tagKey));
	const have = new Set(tree.tags.map((tag) => tagKey(tag.name)));
	const list = tree.tags.filter((tag, index) => tree.tags.slice(index, subtreeEnd(tree.tags, index)).some((one) => wanted.has(tagKey(one.name)))).map(({ name, depth }) => ({ name, level: depth }));
	return [...list, ...names.filter((name) => tagKey(name) && !have.has(tagKey(name))).map((name) => ({ name, level: 0 }))];
}

/**
 * The tree with the tags listed nested and ordered as they are in the list. Every other tag stays
 * under the tag it was under, in its place among the rest. A tag the tree doesn't have joins it,
 * unless it only stands last at the top, where `tagsOver` puts it anyway.
 */
export function nestTags(tree: TagTree, list: readonly NestedTag[]): TagTree {
	const entries = new Map(tree.tags.map((tag) => [tagKey(tag.name), tag]));
	/** Lower-case tags under each tag, in order; `''` is the top. */
	const kids = new Map<string, string[]>([['', []]]);
	const over: string[] = [];
	for (const { name, depth } of tree.tags) {
		over.length = depth;
		kids.get(over.at(-1) ?? '')!.push(tagKey(name));
		kids.set(tagKey(name), []);
		over.push(tagKey(name));
	}
	const placed = new Map<string, string>();
	const wanted = new Map<string, string[]>();
	const line: string[] = [];
	const placing = list.slice(0, list.findLastIndex((tag) => tag.level > 0 || entries.has(tagKey(tag.name))) + 1);
	for (const { name, level } of placing) {
		const key = tagKey(name);
		if (!key || placed.has(key)) continue;
		if (!entries.has(key)) entries.set(key, { name: tagName(name), depth: 0, description: '' });
		if (!kids.has(key)) kids.set(key, []);
		line.length = Math.max(0, Math.min(level, line.length));
		const parent = line.at(-1) ?? '';
		placed.set(key, parent);
		wanted.set(parent, [...(wanted.get(parent) ?? []), key]);
		line.push(key);
	}
	for (const [parent, was] of kids) {
		const order = [...(wanted.get(parent) ?? [])];
		const here = was.filter((key) => !placed.has(key) || placed.get(key) === parent);
		let last = here.length - 1;
		const next = here.map((key, index) => (placed.has(key) ? ((last = index), order.shift()!) : key));
		next.splice(last + 1, 0, ...order);
		kids.set(parent, next);
	}
	const tags: TagEntry[] = [];
	const add = (parent: string, depth: number) => {
		for (const key of kids.get(parent)!) {
			tags.push({ ...entries.get(key)!, depth });
			add(key, depth + 1);
		}
	};
	add('', 0);
	return cleanTagTree({ ...tree, tags });
}

/** A nested list from a request, made safe. */
export const cleanNesting = (value: unknown): NestedTag[] =>
	(Array.isArray(value) ? value.slice(0, 2000) : []).flatMap((one) => {
		const name = tagName((one as Record<string, unknown> | null)?.name);
		return name ? [{ name, level: Math.min(MAX_TAG_DEPTH, Math.max(0, Math.trunc(Number((one as Record<string, unknown>).level)) || 0)) }] : [];
	});

/** Whether two trees hold the same tags in the same places, described the same. */
export const sameTags = (a: TagTree, b: TagTree) => a.tags.length === b.tags.length && a.tags.every((tag, index) => tagKey(tag.name) === tagKey(b.tags[index].name) && tag.depth === b.tags[index].depth && tag.description.trim() === b.tags[index].description.trim());

/** The start of a description as plain text, for lists: its first paragraph, Markdown marks dropped. */
export function tagSummary(description: string, length = 160): string {
	const first = description.split(/\n\s*\n/)[0] ?? '';
	const plain = first
		.replace(/!\[[^\]]*\]\([^)]*\)/g, '')
		.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
		.replace(/<[^>]*>/g, '')
		.replace(/[*_`>#~]/g, '')
		.replace(/\s+/g, ' ')
		.trim();
	return plain.length > length ? `${plain.slice(0, length - 1).trimEnd()}…` : plain;
}

/** How many published posts and drafts carry a tag. */
export interface TagUse {
	posts: number;
	drafts: number;
}

/**
 * Counts keyed again for a tree being edited: a tag renamed or merged in the editor counts under
 * its new name at once. `names` spells each counted key.
 */
export function usesFor(tree: TagTree, uses: Record<string, TagUse>, names: Record<string, string>): Record<string, TagUse> {
	const spell = tagSpeller(tree);
	const out: Record<string, TagUse> = {};
	for (const [key, use] of Object.entries(uses)) {
		const now = tagKey(spell(names[key] ?? key));
		const into = (out[now] ??= { posts: 0, drafts: 0 });
		into.posts += use.posts;
		into.drafts += use.drafts;
	}
	return out;
}

/** The tree with every tag in use that it doesn't organize yet added at the top level, most used first. */
export function withEveryTag(tree: TagTree, uses: Record<string, TagUse>, names: Record<string, string>): TagTree {
	const spell = tagSpeller(tree);
	const have = new Set(tree.tags.map((tag) => tagKey(tag.name)));
	const missing = new Map<string, { name: string; count: number }>();
	for (const [key, use] of Object.entries(uses)) {
		const name = spell(names[key] ?? key);
		const now = tagKey(name);
		if (!now || have.has(now)) continue;
		const entry = missing.get(now) ?? { name, count: 0 };
		entry.count += use.posts * 1000 + use.drafts;
		missing.set(now, entry);
	}
	const added = [...missing.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name)).map(({ name }) => ({ name, depth: 0, description: '' }));
	return { ...tree, tags: [...tree.tags, ...added] };
}

/**
 * What of an edited tree is saved. The file is public, so a tag only drafts use stays out of it
 * until Casey does something with it (describes, nests, hides, or files a tag under it), or it was
 * already there. A tag added by hand, used nowhere yet, is kept.
 */
export function treeToSave(tree: TagTree, uses: Record<string, TagUse>, before: TagTree): TagTree {
	const known = new Set(before.tags.map((tag) => tagKey(tag.name)));
	const hidden = new Set(tree.hidden);
	const now = usesFor(tree, uses, {});
	const tags = tree.tags.filter((tag, i) => {
		const key = tagKey(tag.name);
		const use = now[key];
		const draftOnly = !!use && use.posts === 0 && use.drafts > 0;
		if (!draftOnly || known.has(key)) return true;
		const parent = (tree.tags[i + 1]?.depth ?? -1) > tag.depth;
		return !!tag.description || tag.depth > 0 || parent || hidden.has(key);
	});
	const kept = new Set(tags.map((tag) => tagKey(tag.name)));
	return cleanTagTree({ ...tree, tags, hidden: tree.hidden.filter((key) => kept.has(key) || known.has(key)) });
}

/** The tree with a new tag at the top level, first; the same tree when it already has one by that name. */
export function addTag(tree: TagTree, name: string): TagTree {
	const clean = tagName(name);
	if (!clean || tagIndex(tree, tagKey(clean)) >= 0) return tree;
	return { ...tree, tags: [{ name: clean, depth: 0, description: '' }, ...tree.tags] };
}

/** The tree with its rows put in the order and depths given, by key. */
export function arrangeTags(tree: TagTree, rows: { key: string; depth: number }[]): TagTree {
	const byKey = new Map(tree.tags.map((tag) => [tagKey(tag.name), tag]));
	return cleanTagTree({ ...tree, tags: rows.flatMap((row) => (byKey.has(row.key) ? [{ ...byKey.get(row.key)!, depth: row.depth }] : [])) });
}

/** The tree with one tag's description changed. */
export function describeTag(tree: TagTree, key: string, description: string): TagTree {
	return { ...tree, tags: tree.tags.map((tag) => (tagKey(tag.name) === key ? { ...tag, description } : tag)) };
}

/** The tree with a tag in it: kept where it is, or added at the end, at the top level. */
export function ensureTag(tree: TagTree, name: string): TagTree {
	const clean = tagName(name);
	if (!clean || tagIndex(tree, tagKey(clean)) >= 0) return tree;
	return { ...tree, tags: [...tree.tags, { name: clean, depth: 0, description: '' }] };
}

/**
 * The tree with a tag, and every tag under it, moved under `parent` as its last child, or to the
 * top level, at the end, when `parent` is null. A tag can't go under itself or one of its own.
 */
export function moveTag(tree: TagTree, key: string, parent: string | null): TagTree {
	const index = tagIndex(tree, key);
	if (index < 0) return tree;
	const end = subtreeEnd(tree.tags, index);
	const moving = tree.tags.slice(index, end);
	if (parent !== null && moving.some((tag) => tagKey(tag.name) === parent)) return tree;
	const rest = [...tree.tags.slice(0, index), ...tree.tags.slice(end)];
	const at = parent === null ? -1 : rest.findIndex((tag) => tagKey(tag.name) === parent);
	if (parent !== null && at < 0) return tree;
	const depth = at < 0 ? 0 : rest[at].depth + 1;
	if (depth + Math.max(...moving.map((tag) => tag.depth - moving[0].depth)) > MAX_TAG_DEPTH) return tree;
	const shifted = moving.map((tag) => ({ ...tag, depth: tag.depth - moving[0].depth + depth }));
	const into = at < 0 ? rest.length : subtreeEnd(rest, at);
	return cleanTagTree({ ...tree, tags: [...rest.slice(0, into), ...shifted, ...rest.slice(into)] });
}

/**
 * The tree with a tag's children made `names`, in that order: tags not yet in the tree are added,
 * tags from elsewhere move in with everything under them, and children left out move up to sit
 * beside it. A name that is the tag or one it sits under is passed over.
 */
export function setTagChildren(tree: TagTree, key: string, names: string[]): TagTree {
	let next = tree;
	if (tagIndex(next, key) < 0) return tree;
	const wanted = [...new Map(names.map((name) => tagName(name)).filter(Boolean).map((name) => [tagKey(name), name])).values()];
	const above = new Set([key, ...tagAncestors(next, key).map((tag) => tagKey(tag.name))]);
	const keep = wanted.filter((name) => !above.has(tagKey(name)));
	const parent = tagParent(next, key);
	for (const child of tagChildren(next, key)) {
		if (keep.some((name) => tagKey(name) === tagKey(child.name))) continue;
		next = moveTag(next, tagKey(child.name), null);
		// Beside the tag: under the tag's own parent, or at the top level.
		if (parent) next = moveTag(next, tagKey(child.name), tagKey(parent.name));
	}
	// Moving each wanted child to the end, in turn, leaves them in the order given.
	for (const name of keep) next = moveTag(ensureTag(next, name), tagKey(name), key);
	return next;
}

/** What a tag's page changes about it; whatever is left out stays as it is. */
export interface TagChange {
	/** The tag as it is named now. */
	tag: string;
	/** A new name: a rename, or a merge into a tag already named so. */
	name?: string;
	description?: string;
	hidden?: boolean;
	/** The tag it sits under, or null for the top level. */
	parent?: string | null;
	/** The tags directly under it, in order. */
	children?: string[];
}

/** A change from anywhere (a request), made safe: known fields of the right kinds only. */
export function cleanTagChange(value: unknown): TagChange | null {
	const raw = (value && typeof value === 'object' ? value : {}) as Record<string, unknown>;
	const tag = tagName(raw.tag);
	if (!tag) return null;
	const change: TagChange = { tag };
	if (typeof raw.name === 'string' && tagName(raw.name)) change.name = tagName(raw.name);
	if (typeof raw.description === 'string') change.description = raw.description.replace(/\r\n?/g, '\n').trim().slice(0, MAX_DESCRIPTION);
	if (typeof raw.hidden === 'boolean') change.hidden = raw.hidden;
	if (raw.parent === null || (typeof raw.parent === 'string' && !raw.parent.trim())) change.parent = null;
	else if (typeof raw.parent === 'string' && tagName(raw.parent)) change.parent = tagName(raw.parent);
	if (Array.isArray(raw.children)) change.children = raw.children.slice(0, 200).map(tagName).filter(Boolean);
	return change;
}

/**
 * The tree with one tag changed as its page asks: description, hidden, where it sits, what sits
 * under it, then its name, last, so a rename that merges carries everything else along.
 */
export function editTag(tree: TagTree, change: TagChange): TagTree {
	const key = tagKey(change.tag);
	let next = ensureTag(tree, change.tag);
	if (change.description !== undefined) next = describeTag(next, key, change.description);
	if (change.hidden !== undefined) next = setTagHidden(next, key, change.hidden);
	if (change.parent !== undefined) {
		const parent = change.parent === null ? null : tagKey(change.parent);
		if (parent !== (tagKey(tagParent(next, key)?.name ?? '') || null)) {
			if (change.parent !== null) next = ensureTag(next, change.parent);
			next = moveTag(next, key, parent);
		}
	}
	if (change.children) next = setTagChildren(next, key, change.children);
	if (change.name && change.name !== tagEntry(next, key)?.name) next = renameTag(next, key, change.name);
	return next;
}

/** One change the series editor made to the tags: how those it shows nest, or one tag's description, parent, subtags or name (names last, as the others go by the old ones). */
export type TagStep = { nesting: NestedTag[] } | TagChange;

/** Steps from a request, made safe. */
export const cleanTagSteps = (value: unknown): TagStep[] =>
	(Array.isArray(value) ? value.slice(0, 500) : []).flatMap((one): TagStep[] => {
		const nesting = (one as Record<string, unknown> | null)?.nesting;
		if (nesting) return [{ nesting: cleanNesting(nesting) }];
		const change = cleanTagChange(one);
		return change ? [change] : [];
	});

/** The names these steps give tags that another tag already has: renaming to one would merge the two. */
export function takenNames(tree: TagTree, others: Iterable<string>, steps: readonly TagStep[]): string[] {
	const spell = tagSpeller(tree);
	const have = new Set([...tree.tags.map((tag) => tag.name), ...others].map((name) => tagKey(spell(name))));
	return steps.flatMap((step) => {
		if (!('tag' in step) || !step.name) return [];
		const key = tagKey(step.name);
		const clash = have.has(key) && key !== tagKey(spell(step.tag));
		have.add(key);
		return clash ? [step.name] : [];
	});
}

/** The tree after these steps, one after another, tags spelled as it spells them. */
export function takeSteps(tree: TagTree, steps: readonly TagStep[]): TagTree {
	const spell = tagSpeller(tree);
	return steps.reduce((next, step) => {
		if ('nesting' in step) return nestTags(next, step.nesting.map(({ name, level }) => ({ name: spell(name), level })));
		return cleanTagTree(editTag(next, { ...step, tag: spell(step.tag), ...(step.parent ? { parent: spell(step.parent) } : {}), ...(step.children ? { children: step.children.map(spell) } : {}) }));
	}, tree);
}

/** The steps with one more; a change to the tag last changed joins that one. */
export function withStep(steps: readonly TagStep[], change: TagChange): TagStep[] {
	const last = steps.at(-1);
	return last && 'tag' in last && last.tag === change.tag ? [...steps.slice(0, -1), { ...last, ...change }] : [...steps, change];
}
