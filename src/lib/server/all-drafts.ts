import { bundledDraftPaths } from './bundled-drafts';
import { draftStore } from './publishing/composer-route';
import { publishingConfig } from './publishing/config';
import { listContentDrafts } from './publishing/content-drafts';

/** Every draft kept anywhere, for the owner: the drafts hub or repository, and the content repository. A place that can't be read lists none. */
export async function allDrafts(env: App.Platform['env'] | undefined) {
	const config = publishingConfig(env);
	const store = draftStore(env);
	const [composer, content] = await Promise.all([
		store ? store.list().catch(() => []) : Promise.resolve([]),
		config ? listContentDrafts(config, fetch, bundledDraftPaths()).then(({ drafts }) => drafts, () => []) : Promise.resolve([])
	]);
	return { composer, content };
}
