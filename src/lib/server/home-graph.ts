import { applyAction, type GraphCuration } from '../graph-curation';
import { cleanGraph, graphHash, parseGraph, type SavedGraph } from '../graph-markdown';
import { createGitHubStore } from './publishing/github';

/* Public: the homepage draws it for everyone. */
const KEY = 'graph/graph.json';
const MAX_REPLACED = 200;

/** Where the file lives in the content repository. */
export const GRAPH_CONTENT_PATH = 'pages/home/graph.md';

export async function readGraph(bucket: R2Bucket | undefined): Promise<SavedGraph | null> {
	if (!bucket) return null;
	try {
		const object = await bucket.get(KEY);
		if (!object) return null;
		const raw = (await object.json()) as { markdown?: unknown; replaces?: unknown };
		const markdown = cleanGraph(raw.markdown);
		if (!markdown) return null;
		const replaces = Array.isArray(raw.replaces) ? raw.replaces.filter((hash): hash is string => typeof hash === 'string' && /^[a-f0-9]{8}$/.test(hash)) : [];
		return { markdown, replaces };
	} catch (cause) {
		console.error('Home graph read error:', cause);
		return null;
	}
}

/** Keeps a save, remembering the version it began from and every one before it. */
export async function writeGraph(bucket: R2Bucket, markdown: string, base?: string): Promise<SavedGraph> {
	const before = await readGraph(bucket);
	const hash = graphHash(markdown);
	const replaces = [...new Set([...(before ? [graphHash(before.markdown)] : []), ...(base && /^[a-f0-9]{8}$/.test(base) ? [base] : []), ...(before?.replaces ?? [])])]
		.filter((one) => one !== hash)
		.slice(0, MAX_REPLACED);
	const saved = { markdown, replaces };
	await bucket.put(KEY, JSON.stringify(saved), { httpMetadata: { contentType: 'application/json' } });
	return saved;
}

/** Pages the file now holds no longer need keeping as "Always show". */
export function withoutSaved(curation: GraphCuration, markdown: string): GraphCuration {
	let next = curation;
	for (const { topic, source } of parseGraph(markdown).sources) next = applyAction(next, { action: 'unpin', topic, url: source.url });
	return next;
}

/** Commits the file to the content repository, which the site is next built from. Answers the commit, or null when nothing changed. */
export async function commitGraph(config: Parameters<typeof createGitHubStore>[0], markdown: string, fetcher?: Parameters<typeof createGitHubStore>[1]): Promise<string | null> {
	const store = createGitHubStore(config, fetcher);
	const current = await store.read(GRAPH_CONTENT_PATH);
	if (current?.content === markdown) return null;
	const { commit } = await store.write(GRAPH_CONTENT_PATH, markdown, { ...(current ? { sha: current.sha } : {}), message: 'Update homepage graph' });
	return commit;
}
