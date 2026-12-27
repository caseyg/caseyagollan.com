import { TAG_TREE } from '../data/tag-tree';
import { tagsWithPages } from '../posts';
import type { Post } from '../posts-types';
import type { OutlineEntry, TagOutline } from '../tag-outline';
import { tagKey } from '../tag-tree';
import { bundledDraftPaths } from './bundled-drafts';
import { ProtocolError } from './publishing/auth';
import { draftStore } from './publishing/composer-route';
import { publishingConfig } from './publishing/config';
import { listContentDrafts } from './publishing/content-drafts';
import { readPostingSettings } from './publishing/posting-settings';
import { draftWrittenLines, outlinedTags, type OwnerDrafts } from './tag-outline';

type Env = App.Platform['env'] | undefined;

/** Every draft kept anywhere, for the owner: the drafts hub or repository, and the content repository. */
export async function allDrafts(env: Env): Promise<OwnerDrafts> {
	const config = publishingConfig(env);
	const store = draftStore(env);
	const [composer, content] = await Promise.all([
		store ? store.list().catch(() => []) : Promise.resolve([]),
		config ? listContentDrafts(config, fetch, bundledDraftPaths()).then(({ drafts }) => drafts, () => []) : Promise.resolve([])
	]);
	return { composer, content };
}

/** Every tag a line can link: those with a page, those in the tree, and every series. */
export const linkedTags = (posts: Post[], outlines: TagOutline[]) => new Set([...tagsWithPages(posts), ...TAG_TREE.tags.map((tag) => tagKey(tag.name)), ...outlinedTags(outlines)]);

/** The series with their lines of words saved as article drafts carrying the series' tags. */
export function draftSeries(env: Env, series: { tag: string; entries: OutlineEntry[] }[]) {
	return draftWrittenLines(series, () => allDrafts(env), async (title, tags) => {
		const store = draftStore(env);
		if (!store) throw new ProtocolError(503, 'temporarily_unavailable', 'Drafts can’t be saved here.');
		const { format } = await readPostingSettings(env?.PUBLISHING_STATE);
		return (await store.save('article', { name: title, category: tags.join(', '), format })).id;
	});
}
