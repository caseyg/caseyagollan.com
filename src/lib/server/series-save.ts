import { TAG_TREE } from '../data/tag-tree';
import { tagsWithPages } from '../posts';
import type { Post } from '../posts-types';
import { seriesRows } from '../series-outliner/rows';
import { arrangeSeries } from '../series-places';
import type { OutlineCandidate, OutlineEntry, OutlineLine, TagOutline } from '../tag-outline';
import { tagKey, type TagTree } from '../tag-tree';
import { allDrafts } from './all-drafts';
import { ProtocolError } from './publishing/auth';
import { draftStore } from './publishing/composer-route';
import { readPostingSettings } from './publishing/posting-settings';
import { draftWrittenLines, outlinedTags, seriesToEdit, type OwnerDrafts } from './tag-outline';

type Env = App.Platform['env'] | undefined;

/** Every tag a line can link: those with a page, those in the tree, and every series. */
export const linkedTags = (posts: Post[], outlines: TagOutline[]) => new Set([...tagsWithPages(posts), ...TAG_TREE.tags.map((tag) => tagKey(tag.name)), ...outlinedTags(outlines)]);

/** What the series editor opens with: every series as one document, in the order `/tags` lists them, all a line can link, and the tags. */
export function seriesDocument(posts: Post[], outlines: TagOutline[], tree: TagTree, drafts: OwnerDrafts): { rows: OutlineLine[]; pool: OutlineCandidate[]; tree: TagTree } {
	const { series, pool } = seriesToEdit(posts, drafts, linkedTags(posts, outlines), outlines);
	return { rows: seriesRows(arrangeSeries(series.map((one) => ({ ...one, key: tagKey(one.tag) })), tree.series)), pool, tree };
}

/** The series with their lines of words saved as article drafts carrying the series' tags. */
export function draftSeries(env: Env, series: { tag: string; entries: OutlineEntry[] }[]) {
	return draftWrittenLines(series, () => allDrafts(env), async (title, tags) => {
		const store = draftStore(env);
		if (!store) throw new ProtocolError(503, 'temporarily_unavailable', 'Drafts can’t be saved here.');
		const { format } = await readPostingSettings(env?.PUBLISHING_STATE);
		return (await store.save('article', { name: title, category: tags.join(', '), format })).id;
	});
}
