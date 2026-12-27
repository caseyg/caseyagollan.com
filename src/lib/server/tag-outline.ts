import { TAG_OUTLINES } from '../data/tag-outlines';
import { TAG_TREE } from '../data/tag-tree';
import { getPostPermalink, type Post } from '../posts-types';
import { getPostsByTag, oncePerPosts, tagsWithPages } from '../posts';
import { draftRef, hideDraft, outlineLines, replaceRef, seriesPlace, type SeriesPlace, seriesProgress, type SeriesOutline, type SeriesProgress, sameRef, sharedRefs, type OutlineCandidate, type OutlineEntry, type OutlineLine, type TagOutline } from '../tag-outline';
import { readTagOutlinesFile, TAG_OUTLINES_PATH, tagOutlinesFile } from '../tag-outline-file';
import { arrangeSeries, type SeriesPlaces, type SeriesPlacing } from '../series-places';
import { tagChildren, tagKey, tagSpeller } from '../tag-tree';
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

/** Lower-case tags with an outline, whose pages exist even before any of their posts is published. */
export function outlinedTags(outlines = TAG_OUTLINES): string[] {
	const spell = tagSpeller(TAG_TREE);
	return outlines.map((outline) => tagKey(spell(outline.tag)));
}

/** Every draft by `sameRef`, with where the owner edits it. */
function draftsByRef(composer: DraftSummary[], content: ContentDraft[]): Map<string, OutlineCandidate> {
	const drafts = new Map<string, OutlineCandidate>();
	for (const draft of composer) drafts.set(draftRef(draft.id), { ref: draftRef(draft.id), title: draft.title, href: `/new/${draft.kind}/?draft=${encodeURIComponent(draft.id)}`, draft: true });
	for (const draft of content) drafts.set(sameRef(draft.path), { ref: draft.path, title: draft.title, href: `${draft.path}edit/${draft.pull ? `?pr=${draft.pull.number}` : ''}`, draft: true });
	return drafts;
}

/** Lines whose drafts have their current titles and their editors' addresses. */
const editableLines = (lines: OutlineLine[], drafts: Map<string, OutlineCandidate>): OutlineLine[] =>
	lines.map((line) => {
		const draft = drafts.get(sameRef(line.ref));
		return line.draft && draft ? { ...line, title: draft.title || line.title, href: draft.href } : line;
	});

/** Every series as the owner's composers show it, drafts with their current titles and editors' addresses. An outline of tags alone isn't one. */
export function ownerSeries(outlines: TagOutline[], posts: Post[], composer: DraftSummary[], content: ContentDraft[]): SeriesOutline[] {
	const spell = tagSpeller(TAG_TREE);
	const page = outlinePageFinder(posts, [...tagsWithPages(posts), ...outlinedTags(outlines)], outlines);
	const drafts = draftsByRef(composer, content);
	return outlines.flatMap((outline) => {
		const lines = editableLines(outlineLines(outline.entries, page), drafts);
		return seriesProgress(lines) ? [{ tag: spell(outline.tag), lines }] : [];
	});
}

/**
 * For the owner's view of a tag's outline: the lines with drafts' current titles and their editors'
 * addresses, and everything carrying the tag that isn't on it yet, drafts first.
 */
export function ownerOutline(tag: string, entries: OutlineEntry[], posts: Post[], composer: DraftSummary[], content: ContentDraft[], tags: Iterable<string>, outlines = TAG_OUTLINES): { lines: OutlineLine[]; candidates: OutlineCandidate[]; others: OutlineCandidate[] } {
	const spell = tagSpeller(TAG_TREE);
	const key = tagKey(spell(tag));
	const carries = (list: string[] | undefined) => (list ?? []).some((one) => tagKey(spell(one)) === key);
	const drafts = draftsByRef(composer, content);
	const pages = outlinePages(posts, tags, outlines);
	const lines = editableLines(outlineLines(entries, (ref) => pages.get(sameRef(ref))), drafts);
	const on = new Set(entries.map((entry) => sameRef(entry.ref)));
	const tagged = getPostsByTag(posts, key);
	const candidates: OutlineCandidate[] = [
		...composer.filter((draft) => carries(draft.tags)).map((draft) => drafts.get(draftRef(draft.id))!),
		...content.filter((draft) => carries(draft.tags)).map((draft) => drafts.get(sameRef(draft.path))!),
		...tagChildren(TAG_TREE, key).flatMap((child) => pages.get(sameRef(`/tags/${tagKey(child.name)}/`)) ?? []).map((page) => ({ ref: page.href, title: page.title, href: page.href })),
		...tagged.map((post) => pages.get(sameRef(getPostPermalink(post)))!).map((page) => ({ ref: page.href, title: page.title, href: page.href }))
	].filter((candidate) => candidate && !on.has(sameRef(candidate.ref)));
	// Everything else the owner can link as related, found by searching: every draft, tag, series and post of Casey's own.
	const outlined = new Set(outlinedTags(outlines));
	const others: OutlineCandidate[] = [
		...[...drafts.values()].map((draft) => ({ ...draft, kind: 'draft' as const })),
		...[...pages.values()].filter((page) => page.href.startsWith('/tags/') && page.href !== `/tags/${key}/`).map((page) => ({ ref: page.href, title: page.title, href: page.href, kind: outlined.has(page.href.slice(6, -1)) ? ('series' as const) : ('tag' as const) })),
		...posts.filter((post) => post.type !== 'like' && post.type !== 'repost').map((post) => pages.get(sameRef(getPostPermalink(post)))!).map((page) => ({ ref: page.href, title: page.title, href: page.href, kind: 'post' as const }))
	].filter((one) => one && !on.has(sameRef(one.ref)));
	return { lines, candidates, others };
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

/** Every series a post is part of, with its neighbours, for the post's page. */
export function postSeries(path: string, posts: Post[], tags: Iterable<string>, outlines = TAG_OUTLINES): SeriesPlace[] {
	const spell = tagSpeller(TAG_TREE);
	const held = outlines.filter((outline) => outline.entries.some((entry) => sameRef(entry.ref) === sameRef(path)));
	if (!held.length) return [];
	const page = outlinePageFinder(posts, tags, outlines);
	return held.flatMap((outline) => seriesPlace(spell(outline.tag), outlineLines(outline.entries, page), path) ?? []);
}
