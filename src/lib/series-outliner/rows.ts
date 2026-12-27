import { combineLines, isDraftRef, MAX_OUTLINE_DEPTH, outlineRef, sameRef, type CombinedDrafts, type NewTitle, type OutlineCandidate, type OutlineEntry, type OutlineLine } from '../tag-outline';
import { MAX_TAG_DEPTH, tagKey, tagName, tagsOver, type NestedTag, type TagTree } from '../tag-tree';

/**
 * The series editor's document as plain rows, and the rules for moving them: safe anywhere, no
 * editor in it. A row is an outline line; one with no `ref` is words only, and becomes an article
 * draft when it is saved. With every series in one document, a series' own row stands above its
 * outline at `HEADING`, or below that for one nested in others: -2 under one, -3 under two.
 */
export const HEADING = -1;
export const isHeading = (depth: number) => depth < 0;
/** How many series a heading is nested in, and the depth that says so. */
export const levelOf = (depth: number) => HEADING - depth;
export const headingAt = (level: number) => HEADING - level;

export interface Range {
	from: number;
	/** Just past the last row. */
	to: number;
}

/** Whether a row further down belongs to one at `top`: lines and deeper series to a series, deeper lines to a line. */
const under = (depth: number, top: number) => (isHeading(top) ? !isHeading(depth) || depth < top : depth > top);

/** Just past the last row nested under the one at `index`. */
export function blockEnd(depths: readonly number[], index: number): number {
	let end = index + 1;
	while (end < depths.length && under(depths[end], depths[index])) end++;
	return end;
}

/** The deepest a row may sit after `above`, the depth of the row over it (none at the top). */
export const deepest = (above: number | undefined) => (above === undefined || isHeading(above) ? 0 : Math.min(above + 1, MAX_OUTLINE_DEPTH));

/** The deepest a series may be nested after these rows. */
function deepestLevel(rows: readonly number[]): number {
	const over = rows.findLast(isHeading);
	return over === undefined ? 0 : Math.min(levelOf(over) + 1, MAX_TAG_DEPTH);
}

/** Depths that nest: none more than one below the row above it, or for a series the series above it. Headings stay headings. */
export function nested(depths: readonly number[]): number[] {
	const next: number[] = [];
	for (const depth of depths) next.push(isHeading(depth) ? headingAt(Math.min(levelOf(depth), deepestLevel(next))) : Math.max(0, Math.min(depth, deepest(next.at(-1)))));
	return next;
}

/** The rows that go along when those from `first` to `last` are moved: everything nested under them too. */
export function carried(depths: readonly number[], first: number, last: number): Range {
	const chosen = depths.slice(first, last + 1);
	const headings = chosen.filter(isHeading);
	const top = headings.length ? Math.max(...headings) : depths[last];
	let to = last + 1;
	while (to < depths.length && under(depths[to], top)) to++;
	return { from: first, to };
}

/** Tab and Shift+Tab: the depths with the rows from `first` to `last`, and what is under them, a step in or out. Series step only where they nest (`nest`). */
export function indented(depths: readonly number[], first: number, last: number, step: 1 | -1, nest = false): number[] {
	const { from, to } = carried(depths, first, last);
	const rows = depths.slice(from, to);
	const series = isHeading(rows[0]);
	if (series && !nest) return [...depths];
	if (series) {
		const levels = rows.filter(isHeading).map(levelOf);
		if (step > 0 && (levels[0] + 1 > deepestLevel(depths.slice(0, from)) || Math.max(...levels) >= MAX_TAG_DEPTH)) return [...depths];
	} else if (step > 0 && (rows[0] + 1 > deepest(depths[from - 1]) || Math.max(...rows) >= MAX_OUTLINE_DEPTH)) return [...depths];
	const stepped = rows.map((depth) => (isHeading(depth) === series ? (series ? headingAt(Math.max(0, levelOf(depth) + step)) : Math.max(0, depth + step)) : depth));
	return nested([...depths.slice(0, from), ...stepped, ...depths.slice(to)]);
}

/** Where rows are put down: before the row at `gap` (counted with them still in place), the first at `depth`. */
export interface Spot {
	gap: number;
	depth: number;
}

/** The nearest allowed place to put the rows of `range` down at `gap`, as near `depth` as it can be. Null where that changes nothing or can't be. */
export function spotFor(depths: readonly number[], range: Range, gap: number, depth: number, nest = false): Spot | null {
	const rows = depths.slice(range.from, range.to);
	if (!rows.length) return null;
	if (gap > range.from && gap < range.to) gap = range.from;
	if (isHeading(rows[0])) {
		// A series goes between series, never among one's lines.
		while (gap < depths.length && !isHeading(depths[gap])) gap++;
		if (gap > range.from && gap < range.to) gap = range.to;
		const still = gap === range.from || gap === range.to;
		if (!nest) return still ? null : { gap, depth: HEADING };
		const levels = rows.filter(isHeading).map(levelOf);
		const below = still ? depths[range.to] : depths[gap];
		const most = Math.min(deepestLevel(depths.slice(0, still ? range.from : gap)), Math.max(0, MAX_TAG_DEPTH - (Math.max(...levels) - levels[0])));
		// Shallower than the series below would take that one in.
		const least = Math.min(most, below === undefined ? 0 : levelOf(below));
		const at = headingAt(Math.max(least, Math.min(levelOf(depth), most)));
		return still && at === rows[0] ? null : { gap, depth: at };
	}
	const above = gap === range.to ? depths[range.from - 1] : depths[gap - 1];
	const below = gap === range.from ? depths[range.to] : depths[gap];
	// With series in the document, nothing stands over the first.
	if (above === undefined && depths.some(isHeading)) return null;
	const height = Math.max(...rows) - rows[0];
	const most = Math.min(deepest(above), Math.max(0, MAX_OUTLINE_DEPTH - height));
	// Shallower than the row below would take that row in.
	const least = Math.min(most, Math.max(0, below ?? 0));
	const at = Math.max(least, Math.min(depth, most));
	if ((gap === range.from || gap === range.to) && at === rows[0]) return null;
	return { gap, depth: at };
}

/** Option+Up and Option+Down: where the rows of `range` go one step up or down. */
export function stepSpot(depths: readonly number[], range: Range, direction: 1 | -1, nest = false): Spot | null {
	const depth = depths[range.from];
	if (direction < 0) {
		let gap = range.from - 1;
		while (gap > 0 && under(depths[gap], depth)) gap--;
		return gap < 0 ? null : spotFor(depths, range, gap, depth, nest);
	}
	if (range.to >= depths.length) return null;
	const next = depths[range.to];
	// Past the next row and all under it; into it when it stands higher, as the next series does.
	const higher = isHeading(depth) ? next > depth : next < depth;
	return spotFor(depths, range, higher ? range.to + 1 : blockEnd(depths, range.to), depth, nest);
}

const clean = (text: string) => text.replace(/\s+/g, ' ').trim();

/** Words typed into a line, without the marks of a link never finished. */
export const lineWords = (text: string) => clean(text.replace(/^\s*\[\[/, '').replace(/\]\]\s*$/, ''));

/** What can be linked whose title is exactly these words, whatever their case. */
export function exactly(pool: readonly OutlineCandidate[], words: string): OutlineCandidate | undefined {
	const wanted = clean(words).toLowerCase();
	return wanted ? pool.find((one) => clean(one.title).toLowerCase() === wanted) : undefined;
}

/** What is found for what was typed, the closest first: every word must appear, and titles that start with them lead. */
export function find(pool: readonly OutlineCandidate[], typed: string, limit: number): OutlineCandidate[] {
	const query = clean(typed).toLowerCase().replace(/^#/, '');
	const words = query.split(' ').filter(Boolean);
	if (!words.length) return pool.slice(0, limit);
	const first: OutlineCandidate[] = [];
	const rest: OutlineCandidate[] = [];
	for (const one of pool) {
		const title = one.title.toLowerCase().replace(/^#/, '');
		if (!words.every((word) => title.includes(word))) continue;
		(title.startsWith(query) ? first : rest).push(one);
		if (first.length >= limit) break;
	}
	return [...first, ...rest].slice(0, limit);
}

/** A line that links `one`. */
export function linkedLine(one: OutlineCandidate, depth: number, related = false): OutlineLine {
	return { ref: one.ref, title: one.title || 'Untitled', depth, ...(one.href ? { href: one.href } : {}), ...(one.draft ? { draft: true } : {}), ...(related ? { related: true } : {}), ...(one.named !== undefined ? { named: one.named } : {}) };
}

const escape = (text: string) => text.replace(/[\\[\]]/g, (mark) => `\\${mark}`);

/** Rows as a Markdown list, for the clipboard: links as the outlines file writes them, a series as a heading. */
export function rowsToText(rows: readonly OutlineLine[]): string {
	const top = Math.min(...rows.filter((row) => !isHeading(row.depth)).map((row) => row.depth));
	return rows
		.map((row) => {
			if (isHeading(row.depth)) return `${'#'.repeat(levelOf(row.depth) + 1)} ${row.title.replace(/^#/, '')}`;
			return `${'  '.repeat(row.depth - top)}- ${row.ref ? `[${escape(row.title)}](${row.ref}${row.related ? ' "related"' : ''})` : row.title}`;
		})
		.join('\n');
}

/** Whether a document holds series under their names, and whether those nest. */
export type Headings = 'flat' | 'nested' | false;

/**
 * Rows from pasted text: a list by its indents, bullets or not. A link to a page of the site, an
 * address of one, `[[Title]]` and `#tag` link what they name; anything else is words. `# Tag` starts a
 * series where the document holds them.
 */
export function rowsFromText(text: string, pool: readonly OutlineCandidate[], headings: Headings = false): OutlineLine[] {
	const byRef = new Map(pool.map((one) => [sameRef(one.ref), one]));
	const rows: OutlineLine[] = [];
	const indents: number[] = [];
	for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
		if (!raw.trim()) continue;
		const heading = /^(#{1,6})[ \t]+(.+)$/.exec(raw);
		if (heading && headings) {
			const name = clean(heading[2]).replace(/^#/, '');
			const tag = byRef.get(sameRef(`/tags/${tagKey(name)}/`));
			const depth = headingAt(headings === 'nested' ? heading[1].length - 1 : 0);
			rows.push(tag ? linkedLine(tag, depth) : { ref: '', title: name, depth });
			indents.length = 0;
			continue;
		}
		const [, space, body] = /^([ \t]*)(?:(?:[-*+•]|\d+[.)])[ \t]+(?:\[[ xX]\][ \t]+)?)?(.*)$/.exec(raw)!;
		const indent = space.replace(/\t/g, '    ').length;
		while (indents.length && indents[indents.length - 1] >= indent) indents.pop();
		const depth = indents.length;
		indents.push(indent);
		const words = heading ? heading[2] : body;
		const row = readLine(words, byRef, pool, depth);
		if (row) rows.push(row);
	}
	const depths = nested(rows.map((row) => row.depth));
	return rows.map((row, index) => ({ ...row, depth: depths[index] }));
}

/** The site's path in an address of it, if that is what it is. */
function sitePath(address: string): string {
	const path = address.replace(/^https?:\/\/(?:www\.)?caseyagollan\.com(?=\/)/i, '').replace(/[?#].*$/, '');
	return path.startsWith('/') || isDraftRef(path) ? outlineRef(path) : '';
}

function readLine(text: string, byRef: Map<string, OutlineCandidate>, pool: readonly OutlineCandidate[], depth: number): OutlineLine | null {
	const words = clean(text);
	if (!words) return null;
	const link = /^\[((?:\\.|[^\]\\])*)\]\(([^)\s]+)(?:\s+"([^"]*)")?\)$/.exec(words);
	const title = link ? clean(link[1].replace(/\\([\\[\]])/g, '$1')) : '';
	const ref = link ? sitePath(link[2]) : /^\S+$/.test(words) ? sitePath(words) : '';
	const known = ref ? byRef.get(sameRef(ref)) : undefined;
	const related = link?.[3]?.toLowerCase() === 'related';
	if (known) return linkedLine(known, depth, related);
	// A link the editor doesn't know, such as one copied from a page newer than its list, stays the link it is.
	if (link && ref) return { ref, title: title || 'Untitled', depth, ...(isDraftRef(ref) ? { draft: true } : { href: ref }), ...(related ? { related: true } : {}) };
	const wiki = /^\[\[(.+)\]\]$/.exec(words);
	const named = wiki ? exactly(pool, wiki[1]) : /^#[^\s#]/.test(words) ? exactly(pool.filter((one) => one.ref.startsWith('/tags/')), words) : undefined;
	if (named) return linkedLine(named, depth);
	return { ref: '', title: wiki ? clean(wiki[1]) : title || words, depth };
}

/** One series of the document: its tag, and its outline. */
export interface SeriesPart {
	tag: string;
	lines: OutlineLine[];
	/** How many series it is nested in; none when left out. */
	level?: number;
}

/** A document of several series taken apart at its headings; a series named twice is one. `loose` are lines above the first. */
export function seriesParts(rows: readonly OutlineLine[]): { parts: SeriesPart[]; loose: OutlineLine[] } {
	const parts: SeriesPart[] = [];
	const loose: OutlineLine[] = [];
	let into = loose;
	for (const row of rows) {
		if (!isHeading(row.depth)) {
			into.push(row);
			continue;
		}
		const tag = row.title.replace(/^#/, '').trim();
		let part = parts.find((one) => tagKey(one.tag) === tagKey(tag));
		if (!part) parts.push((part = { tag, lines: [], ...(levelOf(row.depth) ? { level: levelOf(row.depth) } : {}) }));
		into = part.lines;
	}
	return { parts, loose };
}

/** Rows whose words are now drafts, as a save answered them. */
export function withDrafts(rows: readonly OutlineLine[], made: readonly OutlineCandidate[]): OutlineLine[] {
	return rows.map((row) => {
		if (row.ref || isHeading(row.depth)) return row;
		const draft = exactly(made, row.title);
		return draft ? linkedLine(draft, row.depth) : row;
	});
}

/** Every series as one document, each under its name. */
export const seriesRows = (series: readonly SeriesPart[]): OutlineLine[] =>
	series.flatMap(({ tag, lines, level = 0 }) => [!tagKey(tag) ? { ref: '', title: '', depth: headingAt(level) } : linkedLine({ ref: `/tags/${tagKey(tag)}/`, title: `#${tag}`, href: `/tags/${tagKey(tag)}/` }, headingAt(level)), ...lines]);

/** A series' lines as a save keeps them: what is linked twice is there once. */
export function savedLines(lines: readonly OutlineLine[]): OutlineLine[] {
	const seen = new Set<string>();
	const kept = lines.filter(({ ref }) => !ref || (!seen.has(sameRef(ref)) && seen.add(sameRef(ref))));
	const depths = nested(kept.map((line) => line.depth));
	return kept.map((line, index) => (line.depth === depths[index] ? line : { ...line, depth: depths[index] }));
}

/** What a save keeps of a line. */
export const savedEntries = (lines: readonly OutlineLine[]): OutlineEntry[] =>
	lines.map((line) => ({ ref: line.ref, title: line.title, depth: line.depth, ...(line.related ? { related: true } : {}) }));

const isTagRef = (ref: string) => ref.startsWith('/tags/');
/** The tag a line links, as it is named until a save, whatever has been written over it; words on a line are the name themselves. */
export const tagOf = ({ ref, title, named }: Pick<OutlineLine, 'ref' | 'title' | 'named'>) => (isTagRef(ref) && named !== undefined ? named : title).replace(/^#/, '').trim();

/** What is linked by another title than it has, tags with them. */
export function rewritten(rows: readonly OutlineLine[]): NewTitle[] {
	const titles = new Map<string, NewTitle>();
	for (const { ref, title, named } of rows) if (named !== undefined && title && title !== named) titles.set(sameRef(ref), { ref, title });
	return [...titles.values()];
}
/** The posts and drafts whose lines give them another title than they have. */
export const newTitles = (rows: readonly OutlineLine[]): NewTitle[] => rewritten(rows).filter((one) => !isTagRef(one.ref));

/** The tags given another name, by lower-case tag, with those `before` that these lines don't show. */
export function newNames(rows: readonly OutlineLine[], before: Readonly<Record<string, string>> = {}): Record<string, string> {
	const names = { ...before };
	for (const row of rows) if (isTagRef(row.ref) && row.named !== undefined) delete names[tagKey(tagOf(row))];
	for (const row of rows) {
		const name = isTagRef(row.ref) && row.named !== undefined ? tagName(row.title) : '';
		if (tagKey(name) && name !== tagName(tagOf(row))) names[tagKey(tagOf(row))] = name;
	}
	return names;
}

/** Lines with their tags by the names they have, for everything that goes by those. */
export const plainNames = (rows: readonly OutlineLine[]): OutlineLine[] =>
	rows.map((row) => {
		if (!isTagRef(row.ref) || row.named === undefined) return row;
		const { named, ...rest } = row;
		return { ...rest, title: named };
	});

/** Lines, or what they can link, with tags open to renaming: by the names given them, or as they are. */
export const withNames = <T extends OutlineLine | OutlineCandidate>(rows: readonly T[], names: Readonly<Record<string, string>>): T[] =>
	rows.map((row) => {
		if (!isTagRef(row.ref)) return row;
		const name = names[tagKey(tagOf(row))];
		return { ...row, title: name === undefined ? `#${tagOf(row)}` : `#${name}`, named: `#${tagOf(row)}` };
	});

/** Lines, or what they can link, after a save renamed their tags. */
export const renamedTags = <T extends OutlineLine | OutlineCandidate>(rows: readonly T[], names: Readonly<Record<string, string>>): T[] =>
	rows.map((row) => {
		const name = isTagRef(row.ref) ? names[tagKey(tagOf(row))] : undefined;
		return name === undefined ? row : { ...row, ref: `/tags/${tagKey(name)}/`, href: `/tags/${tagKey(name)}/`, title: `#${name}` };
	});

/** Lines, or what they can link, with these titles now the ones their posts and drafts have. */
export function titled<T extends OutlineLine | OutlineCandidate>(rows: readonly T[], titles: readonly NewTitle[]): T[] {
	const byRef = new Map(titles.map((one) => [sameRef(one.ref), one.title]));
	return rows.map((row) => {
		const title = byRef.get(sameRef(row.ref));
		return title === undefined || row.named === undefined ? row : { ...row, title, named: title };
	});
}

/** A document's rows with two drafts made one in each of its series, null for a row that leaves. */
export function combineRows(rows: readonly OutlineLine[], change: CombinedDrafts<OutlineLine>): (OutlineLine | null)[] {
	const next: (OutlineLine | null)[] = [];
	for (let at = 0; at < rows.length; ) {
		let end = at + 1;
		while (end < rows.length && !isHeading(rows[end].depth)) end++;
		next.push(...combineLines(rows.slice(at, end), change));
		at = end;
	}
	return next;
}
/** The same, without the rows that leave. */
export const combinedRows = (rows: readonly OutlineLine[], change: CombinedDrafts<OutlineLine>): OutlineLine[] => combineRows(rows, change).filter((row) => row !== null);

/** What a line can link once two drafts are one. */
export function combinedPool(pool: readonly OutlineCandidate[], { from, into, as }: CombinedDrafts<OutlineLine>): OutlineCandidate[] {
	const other = pool.find((one) => one.ref === from);
	return pool.flatMap((one) => {
		if (one === other) return [];
		if (one.ref !== into) return [one];
		const tags = [...new Set([...(one.tags ?? []), ...(other?.tags ?? [])])];
		return [{ ...one, ref: as.ref, title: as.title, href: as.href, named: as.named, ...(tags.length ? { tags } : {}) }];
	});
}

export interface SeriesChange {
	/** The series that differ, as they are now; one taken out has no entries. */
	series: { tag: string; entries: OutlineEntry[] }[];
	/** Lower-case tags in the order they are in, when that differs. */
	order?: string[];
}

/** What to save of a document of several series that was `before`; null when nothing differs. A name with nothing under it isn't a series yet. */
export function seriesChange(before: readonly OutlineLine[], now: readonly OutlineLine[]): SeriesChange | null {
	const read = (rows: readonly OutlineLine[]) => new Map(seriesParts(rows).parts.filter((part) => part.lines.length).map((part) => [tagKey(part.tag), { tag: part.tag, entries: savedEntries(part.lines) }]));
	const [was, is] = [read(before), read(now)];
	const series = [
		...[...is].filter(([key, one]) => JSON.stringify(one.entries) !== JSON.stringify(was.get(key)?.entries)).map(([, one]) => one),
		...[...was].filter(([key]) => !is.has(key)).map(([, { tag }]) => ({ tag, entries: [] }))
	];
	const order = [...is.keys()];
	const moved = order.join('\n') !== [...was.keys()].filter((key) => is.has(key)).join('\n');
	return series.length || moved ? { series, ...(moved ? { order } : {}) } : null;
}

/** An unsaved edit put back over the series as they are now, which may have been saved elsewhere since: only what the edit changed is taken from it. */
export function editOver(current: readonly OutlineLine[], before: readonly OutlineLine[], edited: readonly OutlineLine[]): OutlineLine[] {
	const now = seriesParts(current).parts;
	const changed = new Set(seriesChange(before, edited)?.series.map((one) => tagKey(one.tag)));
	const { parts, loose } = seriesParts(edited);
	const has = (list: SeriesPart[], tag: string) => list.find((one) => tagKey(one.tag) === tagKey(tag));
	const kept = parts.flatMap((part) => {
		if (changed.has(tagKey(part.tag)) || !part.lines.length) return [part];
		const latest = has(now, part.tag);
		return latest ? [latest] : [];
	});
	return [...loose, ...seriesRows([...kept, ...now.filter((part) => !has(kept, part.tag) && !changed.has(tagKey(part.tag)))])];
}

/** A document of series one after another drawn as the tags nest: each under the tags over it, which are there even with no lines. */
export function nestedRows(rows: readonly OutlineLine[], tree: TagTree): OutlineLine[] {
	const { parts, loose } = seriesParts(rows);
	const lines = new Map(parts.map((part) => [tagKey(part.tag), part.lines]));
	const over = tagsOver(tree, parts.map((part) => part.tag)).map(({ name, level }) => ({ tag: name, level, lines: lines.get(tagKey(name)) ?? [] }));
	return [...loose, ...seriesRows([...over, ...parts.filter((part) => !tagKey(part.tag))])];
}

/**
 * A nested document taken back apart: the series one after another, in the order they had in `rows`
 * when it was opened with new ones last, and how its tags nest. A tag that is only there to hold
 * others is no series.
 */
export function fromNested(edited: readonly OutlineLine[], rows: readonly OutlineLine[], tree: TagTree): { rows: OutlineLine[]; nesting: NestedTag[] } {
	const { parts, loose } = seriesParts(edited);
	const order = seriesParts(rows).parts.map((part) => tagKey(part.tag));
	const place = ({ tag }: SeriesPart) => (order.includes(tagKey(tag)) ? order.indexOf(tagKey(tag)) : order.length);
	const known = new Set(tree.tags.map((tag) => tagKey(tag.name)));
	const series = parts.filter(({ tag, lines }) => lines.length || order.includes(tagKey(tag)) || (tagKey(tag) && !known.has(tagKey(tag))));
	return {
		rows: [...loose, ...seriesRows(series.sort((a, b) => place(a) - place(b)).map(({ tag, lines }) => ({ tag, lines })))],
		nesting: parts.filter(({ tag }) => tagKey(tag)).map(({ tag, level = 0 }) => ({ name: tag, level }))
	};
}
