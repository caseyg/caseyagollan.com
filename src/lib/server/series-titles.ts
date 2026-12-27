import { getAllPosts } from '../posts';
import { getPostPermalink } from '../posts-types';
import { draftRef, isDraftRef, sameRef, type NewTitle } from '../tag-outline';
import { allDrafts } from './all-drafts';
import { ProtocolError } from './publishing/auth';
import { draftStore } from './publishing/composer-route';
import type { publishingConfig } from './publishing/config';
import { pullRequestBranch } from './publishing/content-drafts';
import { readDocument, updateDocument } from './publishing/document';
import { createGitHubStore } from './publishing/github';
import { timestamp } from './publishing/micropub';

type Env = App.Platform['env'] | undefined;
type Config = NonNullable<ReturnType<typeof publishingConfig>>;

/** A post's file under a new title and nothing else, so its address stays; null when it has it already. */
export function retitledFile(markdown: string, title: string, updated: string): string | null {
	return readDocument(markdown).properties.name?.[0] === title ? null : updateDocument(markdown, { replace: { name: [title], updated: [updated] } });
}

/**
 * Posts and drafts given the titles written for them in the series editor. Answers the files of
 * those on the published branch, for the commit that saves the series, and `drafts`, which renames
 * those kept elsewhere: the composer's, and drafts on a pull request's branch. Trying again after a
 * failure writes nothing twice.
 */
export async function retitle(env: Env, config: Config, titles: readonly NewTitle[]): Promise<{ files: { path: string; content: string }[]; drafts: () => Promise<void> }> {
	const updated = timestamp(new Date(), config.timeZone);
	const missing = (title: string) => new ProtocolError(404, 'invalid_request', `“${title}” couldn’t be renamed: it wasn’t found.`);
	const composer = titles.filter((one) => isDraftRef(one.ref));
	const wanted = titles.filter((one) => !isDraftRef(one.ref));
	const posts = new Map((wanted.length ? await getAllPosts() : []).map((post) => [sameRef(getPostPermalink(post)), post.filePath]));
	const paths = new Map<string, NewTitle>();
	const pulls: { path: string; pull: number; one: NewTitle }[] = [];
	const unbuilt = wanted.filter((one) => !posts.get(sameRef(one.ref)));
	const drafted = unbuilt.length ? (await allDrafts(env)).content : [];
	for (const one of wanted) {
		const path = posts.get(sameRef(one.ref));
		const draft = path ? undefined : drafted.find((other) => sameRef(other.path) === sameRef(one.ref));
		if (path) paths.set(path, one);
		else if (!draft) throw missing(one.title);
		else if (draft.pull) pulls.push({ path: draft.file, pull: draft.pull.number, one });
		else paths.set(draft.file, one);
	}
	const read = paths.size ? await createGitHubStore(config).readMany([...paths.keys()]) : [];
	for (const [path, one] of paths) if (!read.some((file) => file.path === path)) throw missing(one.title);
	const files = read.flatMap((file) => {
		const content = retitledFile(file.content, paths.get(file.path)!.title, updated);
		return content === null ? [] : [{ path: file.path, content }];
	});

	async function drafts() {
		const store = composer.length ? draftStore(env) : null;
		for (const { ref, title } of composer) {
			const stored = await store?.read(ref.slice(draftRef('').length));
			if (!stored) throw missing(title);
			if (stored.draft.fields.name !== title) await store!.save(stored.draft.kind, { ...stored.draft.fields, name: title }, stored, stored.sha);
		}
		for (const { path, pull, one } of pulls) {
			const branch = createGitHubStore({ ...config, branch: (await pullRequestBranch(config, pull)).ref });
			const file = await branch.read(path);
			if (!file) throw missing(one.title);
			const content = retitledFile(file.content, one.title, updated);
			if (content !== null) await branch.write(path, content, { sha: file.sha, message: `Rename ${one.title}` });
		}
	}
	return { files, drafts };
}
