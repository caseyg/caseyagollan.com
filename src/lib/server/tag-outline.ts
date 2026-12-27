import { TAG_OUTLINES } from '../data/tag-outlines';
import { TAG_TREE } from '../data/tag-tree';
import { getPostPermalink, type Post } from '../posts-types';
import { oncePerPosts, tagsWithPages } from '../posts';
import { cleanOutline, combineInOutlines, draftRef, hideDraft, isWritten, outlineFor, outlineLines, replaceRef, seriesPlace, type SeriesPlace, seriesProgress, type SeriesOutline, type SeriesProgress, sameRef, sharedRefs, type OutlineCandidate, type OutlineEntry, type OutlineLine, type TagOutline } from '../tag-outline';
import { readTagOutlinesFile, TAG_OUTLINES_PATH, tagOutlinesFile } from '../tag-outline-file';
import { sourceTags } from '../source-tag';
import { arrangeSeries, type SeriesPlaces, type SeriesPlacing } from '../series-places';
import { tagAncestors, tagKey, tagSpeller } from '../tag-tree';
import type { DraftSeries } from '../post-index';
import { indexTitle } from './post-index';
import { createGitHubStore, GitHubStoreError } from './publishing/github';
import type { DraftSummary } from './publishing/composer';
import type { ContentDraft } from './publishing/content-drafts';

type Config = Parameters<typeof createGitHubStore>[0];
type Fetcher = Parameters<typeof createGitHubStore>[1];

/** The outlines as the content repository has them now; the build's copy if GitHub can't be read. */
export async function readTagOutlines(config: Config | null | undefined, fetcher?: Fetcher): Promise<TagOutline[]> {
	if (!config) return TAG_OUTLINES;
	try {
		const file = await createGitHubStore(config, fetcher).read(TAG_OUTLINES_PATH);
		return file ? readTagOutlinesFile(file.content) : [];
	} catch (cause) {
		console.error('Tag outlines read error:', cause);
		return TAG_OUTLINES;
	}
}

/**
 * Reads the outlines from the content repository, changes them and commits the file, which the site
 * is next built from. Read again and tried once more when the file moved in between. Answers the
 * outlines as saved and the commit, or no commit when nothing changed.
 */
/**
 * The outlines file with `change` made, to go into a commit with other files (a tag saved from its
 * page with its outline); null when the change leaves the file as it is.
 */
export async function tagOutlinesChange(config: Config, change: (outlines: TagOutline[]) => TagOutline[], fetcher?: Fetcher): Promise<{ path: string; content: string } | null> {
	const current = await createGitHubStore(config, fetcher).read(TAG_OUTLINES_PATH);
	const outlines = change(current ? readTagOutlinesFile(current.content) : []);
	const markdown = outlines.length ? tagOutlinesFile(outlines) : '';
	if ((current?.content ?? '') === markdown || (!current && !outlines.length)) return null;
	return { path: TAG_OUTLINES_PATH, content: markdown || '\n' };
}

export async function changeTagOutlines(config: Config, change: (outlines: TagOutline[]) => TagOutline[], message: string, fetcher?: Fetcher): Promise<{ outlines: TagOutline[]; commit: string | null }> {
	const store = createGitHubStore(config, fetcher);
	for (let attempt = 0; ; attempt++) {
		const current = await store.read(TAG_OUTLINES_PATH);
		const before = current ? readTagOutlinesFile(current.content) : [];
		const outlines = change(before);
		const markdown = outlines.length ? tagOutlinesFile(outlines) : '';
		if ((current?.content ?? '') === markdown || (!current && !outlines.length)) return { outlines: before, commit: null };
		try {
			const { commit } = await store.write(TAG_OUTLINES_PATH, markdown || '\n', { ...(current ? { sha: current.sha } : {}), message });
			return { outlines, commit };
		} catch (cause) {
			if (attempt || !(cause instanceof GitHubStoreError)) throw cause;
		}
	}
}

/** A page an outline can link: a post the build holds, or a tag's page. */
export type OutlinePage = { title: string; href: string; published?: string; shared?: boolean };

/** Every post by `sameRef`. Naming a post reads its words, so that waits until one is asked for. */
const postsByRef = oncePerPosts((posts) => new Map(posts.map((post) => [sameRef(getPostPermalink(post)), post])));
const titles = new WeakMap<Post, string>();
function titleOf(post: Post): string {
	let title = titles.get(post);
	if (title === undefined) titles.set(post, (title = indexTitle(post)));
	return title;
}

const postPage = (post: Post, shared: Set<string>): OutlinePage => {
	const href = getPostPermalink(post);
	return { title: titleOf(post), href, published: post.date, ...(shared.has(sameRef(href)) ? { shared: true } : {}) };
};
const tagPage = (tag: string): OutlinePage => ({ title: `#${tag}`, href: `/tags/${tagKey(tag)}/` });

/** Finds one page an outline links, by its ref, reading only the posts asked for. */
function outlinePageFinder(posts: Post[], tags: Iterable<string>, outlines: TagOutline[]): (ref: string) => OutlinePage | undefined {
	const shared = sharedRefs(outlines, tagSpeller(TAG_TREE));
	const tagPages = new Map([...tags].map((tag) => [sameRef(tagPage(tag).href), tag]));
	return (ref) => {
		const key = sameRef(ref);
		const tag = tagPages.get(key);
		if (tag !== undefined) return tagPage(tag);
		const post = postsByRef(posts).get(key);
		return post && postPage(post, shared);
	};
}

/** All the site's pages an outline can link, by `sameRef`, those in more than one of `outlines` marked. */
export function outlinePages(posts: Post[], tags: Iterable<string>, outlines: TagOutline[]): Map<string, OutlinePage> {
	const shared = sharedRefs(outlines, tagSpeller(TAG_TREE));
	return new Map([...posts.map((post) => postPage(post, shared)), ...[...tags].map(tagPage)].map((page) => [sameRef(page.href), page]));
}

/** A tag's outline as visitors get it: published lines link, drafts show their working titles. */
export function tagOutlineLines(tag: string, posts: Post[], tags: Iterable<string>, outlines = TAG_OUTLINES): OutlineLine[] {
	const spell = tagSpeller(TAG_TREE);
	const key = tagKey(spell(tag));
	const entries = outlines.find((outline) => tagKey(spell(outline.tag)) === key)?.entries ?? [];
	if (!entries.length) return [];
	const page = outlinePageFinder(posts, tags, outlines);
	return outlineLines(entries, page);
}

/** A tag with a series on its page: its name, its lines and how far it has come. */
export interface SeriesSummary {
	/** The tag as the tree spells it. */
	name: string;
	/** Lower-case tag. */
	key: string;
	lines: OutlineLine[];
	progress: SeriesProgress;
	/** Where Casey put it among the series; one hidden is in no list of them. */
	placing: SeriesPlacing;
}

/** Every tag whose outline holds posts or drafts, as Casey arranged them, new ones in the outlines file's order. */
export function tagSeries(posts: Post[], tags: Iterable<string>, outlines = TAG_OUTLINES, places: SeriesPlaces | undefined = TAG_TREE.series): SeriesSummary[] {
	const spell = tagSpeller(TAG_TREE);
	const page = outlinePageFinder(posts, tags, outlines);
	const series = outlines.flatMap((outline) => {
		const lines = outlineLines(outline.entries, page);
		const progress = seriesProgress(lines);
		const name = spell(outline.tag);
		return progress ? [{ name, key: tagKey(name), lines, progress }] : [];
	});
	return arrangeSeries(series, places);
}

/** Lower-case tags of the series as `tagSeries` has them, those hidden left out, without reading the posts. */
export function seriesTagKeys(outlines = TAG_OUTLINES, places: SeriesPlaces | undefined = TAG_TREE.series): string[] {
	const spell = tagSpeller(TAG_TREE);
	const series = outlines.filter((outline) => outline.entries.some((entry) => !entry.related && !entry.ref.startsWith('/tags/'))).map((outline) => ({ key: tagKey(spell(outline.tag)) }));
	return arrangeSeries(series, places).flatMap((one) => (one.placing === 'hidden' ? [] : [one.key]));
}

/** The series as the owner's drafts lists group by them, in Casey's order, those hidden left out. */
export function draftSeries(outlines = TAG_OUTLINES, places: SeriesPlaces | undefined = TAG_TREE.series): DraftSeries[] {
	const spell = tagSpeller(TAG_TREE);
	const series = outlines.map((outline) => {
		const name = spell(outline.tag);
		return { key: tagKey(name), name, refs: outline.entries.filter((entry) => !entry.related && !entry.ref.startsWith('/tags/')).map((entry) => entry.ref) };
	});
	return arrangeSeries(series, places).flatMap(({ placing, ...one }) => (placing === 'hidden' || !one.refs.length ? [] : [one]));
}

/** Lower-case tags with an outline, whose pages exist even before any of their posts is published. */
export function outlinedTags(outlines = TAG_OUTLINES): string[] {
	const spell = tagSpeller(TAG_TREE);
	return outlines.map((outline) => tagKey(spell(outline.tag)));
}

/** What the owner's drafts are kept as: the drafts hub or repository, and the content repository. */
export interface OwnerDrafts {
	composer: DraftSummary[];
	content: ContentDraft[];
}

/** What a draft goes by: the title it was given, whole, or for an article without one what it says instead, which naming it replaces. Others without one are only described. */
const goesBy = (draft: { title: string; name?: string }, article: boolean) => (draft.name || article ? { title: draft.name ?? draft.title, named: draft.name ?? draft.title } : { title: draft.title });

/** Every draft as a line can link it, by `sameRef`, at its editor's address. */
function draftCandidates({ composer, content }: OwnerDrafts): Map<string, OutlineCandidate> {
	const tagged = (tags: string[] | undefined) => {
		const keys = keysOver(tags);
		return keys.length ? { tags: keys } : {};
	};
	return new Map<string, OutlineCandidate>([
		...composer.map((draft) => [draftRef(draft.id), { ref: draftRef(draft.id), ...goesBy(draft, draft.kind === 'article'), href: draftEditor(draft.id, draft.kind), draft: true, kind: 'draft', ...tagged(draft.tags) }] as const),
		...content.map((draft) => [sameRef(draft.path), { ref: draft.path, ...goesBy(draft, draft.folder === 'articles'), href: `${draft.path}edit/${draft.pull ? `?pr=${draft.pull.number}` : ''}`, draft: true, kind: 'draft', ...tagged(draft.tags) }] as const)
	]);
}

const draftEditor = (id: string, kind = 'article') => `/new/${kind}/?draft=${encodeURIComponent(id)}`;

/** Lower-case tags with every tag they sit under. */
function keysOver(tags: string | string[] | undefined): string[] {
	const spell = tagSpeller(TAG_TREE);
	const keys = [tags ?? []].flat().map((tag) => tagKey(spell(tag)));
	return [...new Set(keys.flatMap((key) => [key, ...tagAncestors(TAG_TREE, key).map((over) => tagKey(over.name))]))];
}

/** Lines whose drafts have their current titles and their editors' addresses. */
const editableLines = (lines: OutlineLine[], drafts: Map<string, OutlineCandidate>): OutlineLine[] =>
	lines.map((line) => {
		const draft = drafts.get(sameRef(line.ref));
		return line.draft && draft ? { ...line, title: draft.title || line.title, href: draft.href, ...(draft.named !== undefined ? { named: draft.named } : {}) } : line;
	});

/** Every series as the owner's composers show it, drafts with their current titles and editors' addresses. An outline of tags alone isn't one. */
export function ownerSeries(outlines: TagOutline[], posts: Post[], composer: DraftSummary[], content: ContentDraft[]): SeriesOutline[] {
	const spell = tagSpeller(TAG_TREE);
	const page = outlinePageFinder(posts, [...tagsWithPages(posts), ...outlinedTags(outlines)], outlines);
	const drafts = draftCandidates({ composer, content });
	return outlines.flatMap((outline) => {
		const lines = editableLines(outlineLines(outline.entries, page), drafts);
		return seriesProgress(lines) ? [{ tag: spell(outline.tag), lines }] : [];
	});
}

/** A post's tags without those an import gave it. */
function tagsGiven(post: Post): string[] {
	const imported = ['pesos', ...sourceTags(post.properties?.['pesos-source'])];
	return [post.category ?? []].flat().filter((tag) => !imported.includes(tagKey(tag)));
}

/**
 * For the owner's series editor: every series as asked (`only` for one tag), its drafts by their
 * current titles and their editors' addresses, and all a line can link, drafts first, each with
 * the tags that say which series it is likeliest for.
 */
export function seriesToEdit(posts: Post[], drafts: OwnerDrafts, tags: Iterable<string>, outlines: TagOutline[], only?: string): { series: { tag: string; lines: OutlineLine[] }[]; pool: OutlineCandidate[] } {
	const spell = tagSpeller(TAG_TREE);
	const byRef = draftCandidates(drafts);
	const pages = outlinePages(posts, tags, outlines);
	// A post's own title, whole, is one its line can change.
	const names = new Map(posts.flatMap((post) => (post.title?.trim() ? [[sameRef(getPostPermalink(post)), post.title.replace(/\s+/g, ' ').trim()] as const] : [])));
	const own = (ref: string) => {
		const named = names.get(sameRef(ref));
		return named === undefined ? {} : { title: named, named };
	};
	const series = (only === undefined ? outlines : [{ tag: only, entries: outlineFor(outlines, only, spell) }]).map((outline) => ({
		tag: spell(outline.tag),
		lines: editableLines(outlineLines(outline.entries, (ref) => pages.get(sameRef(ref))), byRef).map((line) => (line.draft ? line : { ...line, ...own(line.ref) }))
	}));
	const outlined = new Set(outlinedTags(outlines));
	const pool: OutlineCandidate[] = [
		...byRef.values(),
		...posts.flatMap((post): OutlineCandidate[] => {
			// Someone else's post is only for the series whose tag Casey gave it, which where it was imported from isn't.
			if ((post.type === 'like' || post.type === 'repost') && !tagsGiven(post).length) return [];
			const keys = keysOver(post.category);
			const page = pages.get(sameRef(getPostPermalink(post)))!;
			return [{ ref: page.href, title: page.title, ...own(page.href), href: page.href, kind: 'post', ...(keys.length ? { tags: keys } : {}) }];
		}),
		...[...pages.values()].flatMap((page): OutlineCandidate[] => {
			if (!page.href.startsWith('/tags/')) return [];
			const key = page.href.slice('/tags/'.length, -1);
			const over = keysOver(key).slice(1);
			return [{ ref: page.href, title: `#${spell(key)}`, href: page.href, kind: outlined.has(key) ? 'series' : 'tag', ...(over.length ? { tags: over } : {}) }];
		})
	];
	return { series, pool };
}

/**
 * Lines of words alone made into article drafts, for the series they were written in: one draft
 * for a title however many series hold it, carrying each one's tag. A title there is already a draft of
 * is that draft, so a save tried again after a failure makes nothing twice.
 */
export async function draftWrittenLines(
	series: { tag: string; entries: OutlineEntry[] }[],
	existing: () => Promise<OwnerDrafts>,
	create: (title: string, tags: string[]) => Promise<string>
): Promise<{ series: TagOutline[]; made: OutlineCandidate[] }> {
	const written = new Map<string, { title: string; tags: string[] }>();
	for (const { tag, entries } of series) {
		for (const entry of entries.filter(isWritten)) {
			const one = written.get(entry.title.toLowerCase()) ?? { title: entry.title, tags: [] };
			written.set(entry.title.toLowerCase(), { ...one, tags: [...new Set([...one.tags, tag])] });
		}
	}
	const made = new Map<string, OutlineCandidate>();
	if (written.size) {
		for (const draft of draftCandidates(await existing()).values()) if (written.has(draft.title.toLowerCase()) && !made.has(draft.title.toLowerCase())) made.set(draft.title.toLowerCase(), draft);
		for (const [key, { title, tags }] of written) {
			if (made.has(key)) continue;
			const id = await create(title, tags);
			made.set(key, { ref: draftRef(id), title, href: draftEditor(id), draft: true, kind: 'draft', named: title });
		}
	}
	return {
		series: series.map(({ tag, entries }) => ({ tag, entries: cleanOutline(entries.map((entry) => (isWritten(entry) ? { ...entry, ref: made.get(entry.title.toLowerCase())!.ref } : entry))) })),
		made: [...made.values()]
	};
}

/** The path of a published post's address, as an outline links it. */
function pathOf(location: string): string {
	try {
		return new URL(location, 'https://caseyagollan.com').pathname;
	} catch {
		return '';
	}
}

/**
 * A composer draft published: its lines on tag outlines link to the post from now on. Nothing is
 * committed when no outline holds it. Never throws: a draft published is published.
 */
export async function publishOutlineDraft(config: Config, id: string, location: string, title: string, fetcher?: Fetcher): Promise<void> {
	const ref = draftRef(id);
	const to = pathOf(location);
	if (!to) return;
	try {
		await changeTagOutlines(config, (outlines) => replaceRef(outlines, ref, to, title), 'Link a published draft on its tag pages', fetcher);
	} catch (cause) {
		console.error('Tag outline publish error:', cause);
	}
}

/** A draft deleted: its lines leave every outline. Never throws. */
export async function dropOutlineDraft(config: Config, ref: string, fetcher?: Fetcher): Promise<void> {
	try {
		await changeTagOutlines(config, (outlines) => hideDraft(outlines, ref), 'Take a deleted draft off its tag pages', fetcher);
	} catch (cause) {
		console.error('Tag outline drop error:', cause);
	}
}

/** A composer draft added to another (`into`, now `as` with this title): one line stands for both on every outline. Never throws. */
export async function combineOutlineDrafts(config: Config, { from, into, as, title }: { from?: string; into: string; as: string; title: string }, fetcher?: Fetcher): Promise<void> {
	try {
		const change = { ...(from ? { from: draftRef(from) } : {}), into: draftRef(into), as: { ref: draftRef(as), title, depth: 0 } };
		await changeTagOutlines(config, (outlines) => combineInOutlines(outlines, change), 'Combine two drafts on their tag pages', fetcher);
	} catch (cause) {
		console.error('Tag outline combine error:', cause);
	}
}

/** Every series a post is part of, with its neighbours, for the post's page. */
export function postSeries(path: string, posts: Post[], tags: Iterable<string>, outlines = TAG_OUTLINES): SeriesPlace[] {
	const spell = tagSpeller(TAG_TREE);
	const held = outlines.filter((outline) => outline.entries.some((entry) => sameRef(entry.ref) === sameRef(path)));
	if (!held.length) return [];
	const page = outlinePageFinder(posts, tags, outlines);
	return held.flatMap((outline) => seriesPlace(spell(outline.tag), outlineLines(outline.entries, page), path) ?? []);
}
