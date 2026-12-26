import type { RequestHandler } from './$types';
import { contentHistory, contentPath } from '$lib/server/post-history';
import { publishingConfig } from '$lib/server/publishing/config';
import { pullRequestBranch } from '$lib/server/publishing/content-drafts';
import { editorSession } from '$lib/server/publishing/syndication-editor';

/**
 * A published post's versions, oldest first: `GET ?path=articles/2026-12-06-slug.md`.
 * Visitors get the versions in which the post was public, and none when the post keeps its
 * history to itself (`version-history`); the signed-in owner adds `all=1` for every version,
 * drafts included, as the post editor does, and `pr=N` to read a pull request's branch.
 */
export const GET: RequestHandler = async ({ request, url, platform, fetch }) => {
	const env = platform?.env;
	const path = contentPath(url.searchParams.get('path'));
	if (!path) return Response.json({ error: 'Name a post’s file.' }, { status: 400 });
	const everything = url.searchParams.get('all') === '1' && !!(await editorSession(request, env ?? {}).catch(() => null));
	const config = publishingConfig(env);
	// The owner's editor of a draft on a pull request reads that pull request's branch.
	const pr = url.searchParams.get('pr');
	const branch = config && everything && pr && /^\d{1,9}$/.test(pr) ? (await pullRequestBranch(config, Number(pr)).catch(() => undefined))?.ref : undefined;
	const repository = config
		? { owner: config.owner, repo: config.repo, branch: branch ?? config.branch, token: config.token }
		: { owner: 'caseyg', repo: 'caseyagollan-content', branch: 'main', token: env?.GITHUB_CONTENT_TOKEN };
	const headers: Record<string, string> = everything ? { 'cache-control': 'no-store', vary: 'Cookie' } : { 'cache-control': 'public, max-age=120' };
	try {
		const history = await contentHistory(repository, path, fetch, everything);
		return Response.json(history, { headers });
	} catch (cause) {
		console.error(JSON.stringify({ event: 'post_history_failed', path, error: cause instanceof Error ? cause.message : String(cause) }));
		return Response.json({ error: 'The post’s history could not be read.' }, { status: 503, headers: { 'cache-control': 'no-store' } });
	}
};
