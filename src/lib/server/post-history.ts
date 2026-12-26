import * as Automerge from '@automerge/automerge';
import { distinctVersions, historyShown, sittings, type DocumentChange, type PostVersion } from '../post-history';
import { isPublicPost, parsePost, PLURAL_TO_SINGULAR } from './parse-post';
import { draftFromDoc, type DraftDoc } from './publishing/drafts-hub';
import { draftFromMarkdown } from './publishing/draft-file';

/*
 * Where a post's versions come from (`src/lib/post-history.ts` says what a version is):
 * the content repository's commits for a published post, the drafts hub's document or the
 * drafts repository's commits for a composer draft.
 */

export interface Repository { owner: string; repo: string; branch: string; token?: string }

/** At most this many versions are read, the latest ones. */
export const MOST_VERSIONS = 60;
/** A file's earlier names followed back through renames (a slug change moves the file), at most. */
const MOST_RENAMES = 4;

/** A content file's path as it may be asked for: `articles/2026-12-06-slug.md`. */
export function contentPath(value: string | null): string | undefined {
	if (!value || value.length > 300) return;
	const match = value.match(/^([a-z]+)\/([^/\\\u0000-\u001f\u007f]+\.md)$/u);
	if (!match || !Object.hasOwn(PLURAL_TO_SINGULAR, match[1]) || match[2].startsWith('.')) return;
	return value;
}

const encodePath = (path: string) => path.split('/').map(encodeURIComponent).join('/');

function github(repository: Repository, fetcher: typeof fetch) {
	for (const value of [repository.owner, repository.repo]) if (!/^[\w.-]+$/.test(value) || value === '.' || value === '..') throw new Error('Invalid repository');
	const base = `https://api.github.com/repos/${repository.owner}/${repository.repo}`;
	const headers = (accept: string): Record<string, string> => ({
		Accept: accept, 'User-Agent': 'caseyagollan-post-history', 'X-GitHub-Api-Version': '2022-11-28',
		...(repository.token ? { Authorization: `Bearer ${repository.token}` } : {})
	});
	const signal = AbortSignal.timeout(10_000);
	const json = async <T>(path: string): Promise<T> => {
		const response = await fetcher(`${base}${path}`, { headers: headers('application/vnd.github+json'), cache: 'no-store', signal });
		if (!response.ok) throw new Error(`GitHub request failed (${response.status})`);
		return response.json() as Promise<T>;
	};

	/**
	 * A file as it was at a commit. What a commit holds never changes, so it is kept in the
	 * Worker's cache by the commit's hash and path, never by anything that moves.
	 */
	async function fileAt(sha: string, path: string): Promise<string | undefined> {
		const cache = (globalThis as { caches?: { default?: Cache } }).caches?.default;
		const key = new Request(`https://post-history.invalid/${repository.owner}/${repository.repo}/${sha}/${encodePath(path)}`);
		const cached = await cache?.match(key).catch(() => undefined);
		if (cached) return cached.text();
		const response = await fetcher(`${base}/contents/${encodePath(path)}?ref=${sha}`, { headers: headers('application/vnd.github.raw+json'), cache: 'no-store', signal });
		if (response.status === 404) return undefined;
		if (!response.ok) throw new Error(`GitHub content request failed (${response.status})`);
		const text = await response.text();
		await cache?.put(key, new Response(text, { headers: { 'cache-control': 'public, max-age=31536000, immutable' } })).catch(() => undefined);
		return text;
	}

	type Commit = { sha: string; commit: { committer?: { date?: string }; author?: { date?: string } } };

	/**
	 * The commits that changed a file, newest first, each with the path the file had then,
	 * following it back through renames.
	 */
	async function commits(path: string, limit = MOST_VERSIONS): Promise<{ sha: string; at: string; path: string }[]> {
		const found: { sha: string; at: string; path: string }[] = [];
		let current = path;
		let from = repository.branch;
		for (let renames = 0; renames <= MOST_RENAMES && found.length < limit; renames++) {
			const page = await json<Commit[]>(`/commits?path=${encodeURIComponent(current)}&sha=${encodeURIComponent(from)}&per_page=${Math.min(100, limit - found.length + 1)}`);
			const fresh = page.filter(commit => !found.some(seen => seen.sha === commit.sha));
			for (const commit of fresh) found.push({ sha: commit.sha, at: commit.commit.committer?.date ?? commit.commit.author?.date ?? '', path: current });
			const oldest = fresh.at(-1);
			if (!oldest || page.length >= 100 || found.length >= limit) break;
			// The file's first commit here may be where it was renamed from another name.
			const detail = await json<{ files?: { filename: string; status: string; previous_filename?: string }[] }>(`/commits/${oldest.sha}`);
			const renamed = detail.files?.find(file => file.filename === current && file.status === 'renamed' && file.previous_filename);
			if (!renamed?.previous_filename) break;
			current = renamed.previous_filename;
			from = oldest.sha;
		}
		return found.slice(0, limit);
	}

	return { fileAt, commits };
}

/** Runs `work` over `items` a few at a time, keeping their order. */
async function inTurn<T, R>(items: T[], work: (item: T) => Promise<R>, width = 6): Promise<R[]> {
	const results: R[] = new Array(items.length);
	let next = 0;
	await Promise.all(Array.from({ length: Math.min(width, items.length) }, async () => {
		while (next < items.length) {
			const index = next++;
			results[index] = await work(items[index]);
		}
	}));
	return results;
}

export interface ContentHistory {
	/** Whether the post, as it stands now, shows its versions to visitors. */
	shown: boolean;
	/** Oldest first. */
	versions: PostVersion[];
}

/**
 * A published post's versions from the content repository's history. `everything` (the owner)
 * keeps versions saved while the post was a draft, unlisted or deleted; visitors get only those
 * it was public in, and none when the post says its history is not shown.
 */
export async function contentHistory(repository: Repository, path: string, fetcher: typeof fetch, everything = false): Promise<ContentHistory> {
	const client = github(repository, fetcher);
	const commits = await client.commits(path);
	const read = await inTurn(commits, async commit => {
		const text = await client.fileAt(commit.sha, commit.path);
		if (text === undefined) return undefined;
		const [folder, file] = commit.path.split('/');
		try { return { commit, post: parsePost(text, folder, file) }; } catch { return undefined; }
	});
	const latest = read.find(item => !!item)?.post;
	const shown = !!latest && historyShown(latest.type, latest.properties);
	if (!everything && (!shown || !latest || !isPublicPost(latest))) return { shown, versions: [] };
	const versions = read.flatMap(item => {
		if (!item || (!everything && !isPublicPost(item.post))) return [];
		const { post, commit } = item;
		return [{ id: commit.sha, at: commit.at, ...(post.title ? { title: post.title } : {}), ...(post.summary ? { summary: post.summary } : {}), content: post.content, format: post.contentFormat }];
	});
	return { shown, versions: distinctVersions(versions) };
}

/** A composer draft's text as a version. */
function draftVersion(id: string, at: string, title: string | undefined, content: string | undefined, format: string | undefined): PostVersion {
	return { id, at, ...(title ? { title } : {}), content: content ?? '', format: format === 'html' || format === 'text' ? format : 'markdown' };
}

/**
 * A drafts hub draft's versions from its document: each sitting of writing (`sittings`) is one,
 * read as the draft stood when the sitting ended. The latest ones only.
 */
export function hubDraftHistory(bytes: Uint8Array, id: string): PostVersion[] {
	const doc = Automerge.load<DraftDoc>(bytes);
	const changes: DocumentChange[] = Automerge.getAllChanges(doc).map(change => {
		const decoded = Automerge.decodeChange(change);
		return { hash: decoded.hash!, time: decoded.time, deps: decoded.deps };
	});
	const versions = sittings(changes).slice(-MOST_VERSIONS).flatMap(sitting => {
		try {
			const draft = draftFromDoc(Automerge.view(doc, sitting.heads), id);
			return [draftVersion(sitting.heads.join('.'), new Date(sitting.time * 1000).toISOString(), draft.fields.name, draft.fields.content, draft.fields.format)];
		} catch { return []; }
	});
	return distinctVersions(versions);
}

/** A draft kept as a file in the drafts repository: its versions from that repository's commits. */
export async function fileDraftHistory(repository: Repository, file: string, fetcher: typeof fetch): Promise<PostVersion[]> {
	const client = github(repository, fetcher);
	const commits = await client.commits(`drafts/${file}`);
	const versions = await inTurn(commits, async commit => {
		const text = await client.fileAt(commit.sha, commit.path);
		if (text === undefined || !commit.path.endsWith('.md')) return undefined;
		try {
			const draft = draftFromMarkdown(commit.path.split('/').pop()!.replace(/\.md$/, ''), text);
			return draftVersion(commit.sha, commit.at, draft.fields.name, draft.fields.content, draft.fields.format);
		} catch { return undefined; }
	});
	return distinctVersions(versions.filter(version => !!version));
}
