import { tagKey, tagName } from './tag-tree';

/**
 * A tag's outline: the posts, drafts and tags Casey lines up on the tag's page, in order, nested
 * under one another. A series starts as an outline of drafts, shown by their working titles, and
 * fills in as they are published. Kept in the content repository as one Markdown file
 * (`tag-outline-file.ts`); this module is the shape and the rules, safe anywhere.
 */
export interface OutlineEntry {
	/** A page on the site (`/2026/12/01/slug/`, `/tags/name/`), or a draft on the drafts hub or in the drafts repository (`draft:<id>`). */
	ref: string;
	/** What the line says: a post's or draft's title as it was when added. A published post shows its own title. */
	title: string;
	/** How deep it sits, from 0 at the top. */
	depth: number;
	/** Linked from the series without being part of it: out of its count and its previous and next. */
	related?: boolean;
}

export interface TagOutline {
	/** The tag as written. */
	tag: string;
	entries: OutlineEntry[];
}

/** A line as a page draws it: a link once its post is published, the working title until then. */
export interface OutlineLine {
	ref: string;
	title: string;
	depth: number;
	/** Where it links; none for a draft. */
	href?: string;
	/** Not published yet. */
	draft?: boolean;
	related?: boolean;
	/** A published post's date. */
	published?: string;
	/** In more than one series, so it has an address inside each. */
	shared?: boolean;
	/** For the owner's editor: the title its post or draft has of its own, which can be changed there. None for what is only described: a tag, a note by its first words. */
	named?: string;
}

/** Something the owner can put on a tag's outline: a post, a tag under it, or a draft carrying the tag. */
export interface OutlineCandidate {
	ref: string;
	title: string;
	/** Where the owner opens it: the post, the tag's page, the draft's editor. */
	href?: string;
	draft?: boolean;
	/** What it is, for the owner's search: a tag with an outline is a series. */
	kind?: 'draft' | 'post' | 'tag' | 'series';
	/** Lower-case tags it carries, and the tags over those: the series it is likeliest for. */
	tags?: string[];
	/** The title it has of its own, as on a line. */
	named?: string;
}

export const MAX_OUTLINE_DEPTH = 5;
const MAX_ENTRIES = 500;
const MAX_TITLE = 200;
/** The longest title a post can be given in the series editor. */
const MAX_NAME = 500;

const DRAFT = 'draft:';
export const draftRef = (id: string) => `${DRAFT}${id}`;
export const isDraftRef = (ref: string) => ref.startsWith(DRAFT);

/** A ref made safe: a same-site path or a draft id, nothing that could leave the site. */
export function outlineRef(value: unknown): string {
	if (typeof value !== 'string') return '';
	// A tag's address has its spaces written out, as a link in the outlines file has none.
	const ref = value.trim().replace(/^\/tags\/.*$/, (path) => path.replace(/ /g, '%20'));
	if (ref.startsWith(DRAFT)) return /^draft:[\w.-]{1,120}$/.test(ref) ? ref : '';
	return /^\/(?!\/)[^\s()<>\\]{0,300}$/.test(ref) ? ref : '';
}

/** One spelling for a page, so `/a/b` and `/a/b/` are the same line. */
export const sameRef = (ref: string) => (isDraftRef(ref) ? ref : ref.replace(/%20/g, ' ').replace(/\/+$/, '') || '/');

/** The outline ref for a drafts hill chart key: `c:<id>` is a composer draft, `p:<path>` a post marked draft at its own address. */
export function refFromHillKey(key: string): string {
	if (key.startsWith('c:')) return outlineRef(draftRef(key.slice(2)));
	if (key.startsWith('p:')) return outlineRef(key.slice(2));
	return '';
}

const cleanTitle = (value: unknown) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, MAX_TITLE) : '');

/** Entries from anywhere, made safe: one line per ref, depths that nest. */
export const cleanOutline = (value: unknown): OutlineEntry[] => cleanEntries(value, false);

/** Entries as the series editor sends them: a line of words alone has no ref (`''`), and is to become a draft with that title. */
export const cleanWrittenOutline = (value: unknown): OutlineEntry[] => cleanEntries(value, true);

function cleanEntries(value: unknown, written: boolean): OutlineEntry[] {
	const entries: OutlineEntry[] = [];
	const seen = new Set<string>();
	for (const row of Array.isArray(value) ? value.slice(0, MAX_ENTRIES) : []) {
		const item = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
		const ref = outlineRef(item.ref);
		const words = written && !ref && !item.ref ? cleanTitle(item.title).toLowerCase() : '';
		if (!ref && !words) continue;
		// No ref holds a space, so words never pass for one.
		const same = ref ? sameRef(ref) : ` ${words}`;
		if (seen.has(same)) continue;
		seen.add(same);
		const wanted = Number.isInteger(item.depth) ? (item.depth as number) : 0;
		const deepest = entries.length ? Math.min(entries[entries.length - 1].depth + 1, MAX_OUTLINE_DEPTH) : 0;
		entries.push({ ref, title: cleanTitle(item.title), depth: Math.max(0, Math.min(wanted, deepest)), ...(item.related === true ? { related: true } : {}) });
	}
	return entries;
}

/** A post or draft given another title. */
export interface NewTitle {
	ref: string;
	title: string;
}

/** Titles as the series editor sends them, made safe: one per post or draft, never empty, never a tag's. */
export function cleanNewTitles(value: unknown): NewTitle[] {
	const titles = new Map<string, NewTitle>();
	for (const row of Array.isArray(value) ? value.slice(0, MAX_ENTRIES) : []) {
		const item = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
		const ref = outlineRef(item.ref);
		const title = typeof item.title === 'string' ? item.title.replace(/\s+/g, ' ').trim().slice(0, MAX_NAME) : '';
		if (ref && title && !ref.startsWith('/tags/')) titles.set(sameRef(ref), { ref, title });
	}
	return [...titles.values()];
}

/** The outlines with posts and drafts under their new titles, wherever they are. */
export function withNewTitles(outlines: TagOutline[], titles: readonly NewTitle[]): TagOutline[] {
	if (!titles.length) return outlines;
	const byRef = new Map(titles.map((one) => [sameRef(one.ref), one.title]));
	return outlines.map((outline) => ({ ...outline, entries: cleanOutline(outline.entries.map((entry) => ({ ...entry, title: byRef.get(sameRef(entry.ref)) ?? entry.title }))) }));
}

/** The outlines after tags were renamed: each under its tag as it is spelled now, and lines that link one at its new address. */
export function withRenamedTags(outlines: TagOutline[], spell: (name: string) => string): TagOutline[] {
	return outlines.map((outline) => ({
		tag: spell(outline.tag),
		entries: outline.entries.map((entry) => {
			const old = /^\/tags\/([^/]+)\/?$/.exec(entry.ref)?.[1];
			const name = old?.replace(/%20/g, ' ') ?? '';
			const now = spell(name);
			return !name || tagKey(now) === tagKey(name) ? entry : { ...entry, ref: `/tags/${tagKey(now)}/`, title: `#${now}` };
		})
	}));
}

/** A line of the series editor that is words alone. */
export const isWritten = (entry: { ref: string }) => !entry.ref;

/** Every tag's outline, made safe: one per tag, none empty. */
export function cleanOutlines(value: unknown): TagOutline[] {
	const seen = new Set<string>();
	const outlines: TagOutline[] = [];
	for (const row of Array.isArray(value) ? value : []) {
		const item = (row && typeof row === 'object' ? row : {}) as Record<string, unknown>;
		const tag = tagName(item.tag);
		const key = tagKey(tag);
		const entries = cleanOutline(item.entries);
		if (!key || seen.has(key) || !entries.length) continue;
		seen.add(key);
		outlines.push({ tag, entries });
	}
	return outlines;
}

/** A tag's outline, found by the tag however it is spelled, through the tag's renames (`spell`). */
export function outlineFor(outlines: TagOutline[], tag: string, spell: (name: string) => string = (name) => name): OutlineEntry[] {
	const key = tagKey(spell(tag));
	return outlines.find((outline) => tagKey(spell(outline.tag)) === key)?.entries ?? [];
}

/** The outlines with one tag's set to `entries` (taken out when empty). */
export function withOutline(outlines: TagOutline[], tag: string, entries: OutlineEntry[]): TagOutline[] {
	const key = tagKey(tag);
	const clean = cleanOutline(entries);
	const rest = outlines.filter((outline) => tagKey(outline.tag) !== key);
	if (!clean.length) return rest;
	const at = outlines.findIndex((outline) => tagKey(outline.tag) === key);
	const next = { tag: at >= 0 ? outlines[at].tag : tagName(tag), entries: clean };
	if (at < 0) return [...rest, next];
	return [...rest.slice(0, at), next, ...rest.slice(at)];
}

/** The outlines with one tag's set, under the tag as it is spelled now: one kept under a spelling it had before is replaced. */
export function setOutline(outlines: TagOutline[], tag: string, entries: OutlineEntry[], spell: (name: string) => string): TagOutline[] {
	const now = spell(tag);
	return withOutline(outlines.filter((outline) => tagKey(outline.tag) === tagKey(now) || tagKey(spell(outline.tag)) !== tagKey(now)), now, entries);
}

/** The entries without the line at `index`; the lines nested under it move up a level. */
export function removeEntry(entries: OutlineEntry[], index: number): OutlineEntry[] {
	const gone = entries[index];
	if (!gone) return entries;
	const next = entries.slice(0, index);
	let at = index + 1;
	for (; at < entries.length && entries[at].depth > gone.depth; at++) next.push({ ...entries[at], depth: entries[at].depth - 1 });
	return cleanOutline([...next, ...entries.slice(at)]);
}

/** Whether a draft is on any tag's outline. */
export const outlinesHold = (outlines: TagOutline[], ref: string) => outlines.some((outline) => outline.entries.some((entry) => !entry.related && sameRef(entry.ref) === sameRef(ref)));

/**
 * A draft shown on its tags' pages: added at the end of each tag's outline it isn't on yet. Its
 * title is brought up to date where it already is.
 */
export function showDraft(outlines: TagOutline[], ref: string, title: string, tags: string[]): TagOutline[] {
	let next = outlines;
	for (const tag of tags) {
		const entries = outlineFor(next, tag);
		const at = entries.findIndex((entry) => sameRef(entry.ref) === sameRef(ref));
		next = withOutline(next, tag, at >= 0 ? entries.map((entry, index) => (index === at && title ? { ...entry, title } : entry)) : [...entries, { ref, title, depth: 0 }]);
	}
	return next;
}

/** A draft taken off every tag's page. */
export function hideDraft(outlines: TagOutline[], ref: string): TagOutline[] {
	let next = outlines;
	for (const outline of outlines) {
		let entries = outline.entries;
		let at: number;
		while ((at = entries.findIndex((entry) => sameRef(entry.ref) === sameRef(ref))) >= 0) entries = removeEntry(entries, at);
		if (entries !== outline.entries) next = withOutline(next, outline.tag, entries);
	}
	return next;
}

/** One draft added to another: `into` is `as` now, and `from` is gone (none when it couldn't be deleted). */
export interface CombinedDrafts<T extends OutlineEntry = OutlineEntry> {
	from?: string;
	into: string;
	as: T;
}

/**
 * One outline's lines with two of its drafts made one, null for a line that leaves: the draft that
 * took the other in keeps its place, or takes the other's where only that was there. Lines nested
 * under one that leaves move up a level.
 */
export function combineLines<T extends OutlineEntry>(lines: readonly T[], { from, into, as }: CombinedDrafts<T>): (T | null)[] {
	const isInto = (line: T) => sameRef(line.ref) === sameRef(into);
	let there = lines.some(isInto);
	const left: number[] = [];
	return lines.map((line) => {
		while (left.length && line.depth <= left[left.length - 1]) left.pop();
		const depth = line.depth - left.length;
		const gone = from !== undefined && sameRef(line.ref) === sameRef(from);
		if (gone && there) {
			left.push(line.depth);
			return null;
		}
		if (gone || isInto(line)) {
			there = true;
			return { ...as, depth, related: undefined, ...(line.related ? { related: true } : {}) };
		}
		return depth === line.depth ? line : { ...line, depth };
	});
}

/** Every tag's outline with two drafts made one. */
export const combineInOutlines = (outlines: TagOutline[], change: CombinedDrafts): TagOutline[] =>
	outlines.map((outline) => ({ ...outline, entries: cleanOutline(combineLines(outline.entries, change).filter((entry) => entry !== null)) }));

/** The series where a draft would take the place of the one added to it. */
export const placesTaken = (outlines: TagOutline[], into: string, from: string): string[] =>
	outlines.filter(({ entries }) => entries.some((entry) => sameRef(entry.ref) === sameRef(from)) && !entries.some((entry) => sameRef(entry.ref) === sameRef(into))).map((outline) => outline.tag);

/** A draft published: its lines now point at the post. */
export function replaceRef(outlines: TagOutline[], from: string, to: string, title?: string): TagOutline[] {
	const target = outlineRef(to);
	if (!target) return outlines;
	return outlines.map((outline) => ({
		...outline,
		entries: cleanOutline(outline.entries.map((entry) => (sameRef(entry.ref) === sameRef(from) ? { ...entry, ref: target, title: title || entry.title } : entry)))
	}));
}

/**
 * Lines to draw: a page the site has links with its own title (`pages`, by `sameRef`); a draft
 * shows its working title; a page the site no longer has is left out, its lines moving up.
 */
export function outlineLines(entries: OutlineEntry[], pages: (ref: string) => { title: string; href: string; published?: string; shared?: boolean } | undefined): OutlineLine[] {
	let kept = entries;
	for (let index = kept.length - 1; index >= 0; index--) {
		const entry = kept[index];
		if (!isDraftRef(entry.ref) && !pages(entry.ref) && !entry.title) kept = removeEntry(kept, index);
	}
	return kept.map((entry): OutlineLine => {
		const related = entry.related ? { related: true } : {};
		if (isDraftRef(entry.ref)) return { ref: entry.ref, title: entry.title || 'Untitled', depth: entry.depth, draft: true, ...related };
		const page = pages(entry.ref);
		// A post marked draft in the content repository has an address but no page yet.
		return page ? { ref: entry.ref, title: page.title || entry.title, href: page.href, depth: entry.depth, ...(page.published ? { published: page.published } : {}), ...(page.shared ? { shared: true } : {}), ...related } : { ref: entry.ref, title: entry.title, depth: entry.depth, draft: true, ...related };
	});
}

/** Where a post sits in a series: its tag, its place among the published posts, the ones on either side. */
export interface SeriesPlace {
	tag: string;
	href: string;
	/** From 1, among the series' lines in reading order, drafts counted (tag pages aren't). */
	place: number;
	/** Every line of the series, drafts included. */
	count: number;
	previous?: { title: string; href: string };
	next?: { title: string; href: string };
	/** The post's address inside this series; its own when it is in no other. */
	here: string;
	/** The whole outline, for showing the series beside the post. */
	lines: OutlineLine[];
}

/** A post's address inside a series, its permalink with `in/` the series: the same post, browsed in that company. */
export const inSeries = (href: string, tag: string) => `${href.replace(/\/$/, '')}/in/${encodeURIComponent(tagKey(tag))}/`;

/** The posts and drafts on more than one tag's outline, by `sameRef`: only these are read inside a series. A related line doesn't make a post part of one. */
export function sharedRefs(outlines: TagOutline[], spell: (name: string) => string = (name) => name): Set<string> {
	const tags = new Map<string, Set<string>>();
	for (const outline of outlines) {
		for (const entry of outline.entries) {
			if (entry.related) continue;
			const ref = sameRef(entry.ref);
			tags.set(ref, (tags.get(ref) ?? new Set()).add(tagKey(spell(outline.tag))));
		}
	}
	return new Set([...tags].filter(([, held]) => held.size > 1).map(([ref]) => ref));
}

/** Where a line of a series leads: a published post that is in other series too, inside this one; anything else, to its own page. */
export function seriesHref(line: OutlineLine, tag?: string): string | undefined {
	return line.href && tag && line.shared && !line.draft && !line.related && !line.href.startsWith('/tags/') ? inSeries(line.href, tag) : line.href;
}

/**
 * A post's place in a tag's outline, read top to bottom with nested lines in between: previous and
 * next skip drafts and tag pages, so they always lead to a published post. None when it isn't on it.
 */
export function seriesPlace(tag: string, lines: OutlineLine[], path: string): SeriesPlace | undefined {
	const posts = lines.filter((line) => line.href && !line.draft && !line.related && !line.href.startsWith('/tags/'));
	const at = posts.findIndex((line) => sameRef(line.ref) === sameRef(path) || sameRef(line.href!) === sameRef(path));
	if (at < 0) return undefined;
	const link = (line: OutlineLine | undefined) => (line ? { title: line.title, href: seriesHref(line, tag)! } : undefined);
	const pieces = lines.filter((line) => !line.related && !line.ref.startsWith('/tags/'));
	return {
		tag,
		href: `/tags/${tagKey(tag)}/`,
		place: pieces.indexOf(posts[at]) + 1,
		count: pieces.length,
		here: seriesHref(posts[at], tag)!,
		...(posts[at - 1] ? { previous: link(posts[at - 1]) } : {}),
		...(posts[at + 1] ? { next: link(posts[at + 1]) } : {}),
		lines
	};
}

/** A series on its own, before anything is placed in it. */
export interface SeriesOutline {
	tag: string;
	lines: OutlineLine[];
}

/** A series beside a post being written: its place in it once it is on the outline, none while it only carries the tag. */
export type WritingPlace = Omit<SeriesPlace, 'place'> & { place?: number };

/**
 * The series a post being written belongs to: those whose outline holds it (`ref`; none before it
 * is first saved), then those whose tag it carries without being on the outline yet.
 */
export function writingSeries(series: SeriesOutline[], ref: string | undefined, tags: string[]): WritingPlace[] {
	const carried = new Set(tags.map(tagKey));
	const found = series.flatMap(({ tag, lines }): WritingPlace[] => {
		const pieces = lines.filter((line) => !line.related && !line.ref.startsWith('/tags/'));
		const at = ref ? pieces.findIndex((line) => sameRef(line.ref) === sameRef(ref)) : -1;
		if (at < 0 && !carried.has(tagKey(tag))) return [];
		const href = `/tags/${tagKey(tag)}/`;
		return [{ tag, href, here: href, count: pieces.length, lines, ...(at >= 0 ? { place: at + 1 } : {}) }];
	});
	return [...found.filter((one) => one.place), ...found.filter((one) => !one.place)];
}

/** A hill chart's drafts narrowed to those on an outline, in its order. Each keeps the main hill's shown or hidden. */
export function seriesHillItems<T extends { key: string; hidden?: boolean }>(items: T[], entries: OutlineEntry[]): T[] {
	const refs = entries.filter((entry) => !entry.related).map((entry) => sameRef(entry.ref));
	const place = (item: T) => refs.indexOf(sameRef(refFromHillKey(item.key) || '\0'));
	return items.filter((item) => place(item) >= 0).sort((a, b) => place(a) - place(b));
}

/**
 * The hill with every draft that an outline already shows by title shown on it too. Run once, when
 * tag pages' hills stopped showing all of an outline's drafts and began to follow the main hill.
 */
export function showOutlinedDrafts<T extends { key: string; hidden: boolean }>(items: T[], outlines: TagOutline[]): T[] {
	const refs = new Set(outlines.flatMap((outline) => outline.entries.filter((entry) => !entry.related).map((entry) => sameRef(entry.ref))));
	return items.map((item) => (item.hidden && refs.has(sameRef(refFromHillKey(item.key) || '\0')) ? { ...item, hidden: false } : item));
}

/** How far a series has come: its published posts and all its pieces, drafts counted (tag pages and related lines aren't). */
export interface SeriesProgress {
	published: number;
	total: number;
}

/** A series' progress in words: "3 published / 2 drafts". */
export function progressWords(progress: SeriesProgress): string {
	const drafts = progress.total - progress.published;
	return [progress.published || !drafts ? `${progress.published} published` : '', drafts ? `${drafts} draft${drafts === 1 ? '' : 's'}` : ''].filter(Boolean).join(' / ');
}

/** A series' progress from its lines; none when it holds no posts or drafts, only tags. */
export function seriesProgress(lines: OutlineLine[]): SeriesProgress | undefined {
	const pieces = lines.filter((line) => !line.related && !line.ref.startsWith('/tags/'));
	if (!pieces.length) return undefined;
	return { published: pieces.filter((line) => line.href && !line.draft).length, total: pieces.length };
}
