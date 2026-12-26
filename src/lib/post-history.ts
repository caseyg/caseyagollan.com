/*
 * A post's earlier versions, scrubbed through with a slider on its page and in the editors.
 *
 * Published posts keep their versions in the content repository's history: every commit that
 * changed the post's file is a version (`src/lib/server/post-history.ts`). Composer drafts keep
 * theirs on the drafts hub, as the changes of their Automerge document, grouped into sittings
 * here, or in the drafts repository's history for a draft that is a file there.
 *
 * Whether visitors may scrub a post's versions is the post's `version-history` property: `true`
 * or `false`, kept only when it differs from its type's default. Articles show theirs unless
 * told not to; other posts show theirs only when told to.
 */

/** The property that says whether visitors see a post's version history. */
export const VERSION_HISTORY = 'version-history';

/** One version of a post's words. */
export interface PostVersion {
	/** A commit's hash, or a draft document's heads joined by `.`. */
	id: string;
	/** When the version was made, as an ISO timestamp. */
	at: string;
	title?: string;
	summary?: string;
	content: string;
	format?: 'text' | 'html' | 'markdown';
}

/** Whether a post of this type shows its version history when its property says nothing. */
export function historyByDefault(type: string | undefined): boolean {
	return type === 'article';
}

/** A property value read as yes or no, whether YAML gave a boolean or a form gave a string. */
function yesNo(value: unknown): boolean | undefined {
	const first = Array.isArray(value) ? value[0] : value;
	if (first === true || first === 'true') return true;
	if (first === false || first === 'false') return false;
	return undefined;
}

/** Whether visitors may scrub this post's versions. */
export function historyShown(type: string | undefined, properties: Record<string, unknown> | undefined): boolean {
	return yesNo(properties?.[VERSION_HISTORY]) ?? historyByDefault(type);
}

/**
 * The value to keep for a post's choice: `undefined` when it is the type's default, so files
 * only carry the property when it says something.
 */
export function historyValue(type: string | undefined, shown: boolean): 'true' | 'false' | undefined {
	return shown === historyByDefault(type) ? undefined : shown ? 'true' : 'false';
}

/**
 * Versions oldest first, without one that reads the same as the version before it (a commit
 * that only added a syndication link changes nothing a reader sees).
 */
export function distinctVersions(versions: PostVersion[]): PostVersion[] {
	const sorted = [...versions].sort((a, b) => a.at.localeCompare(b.at));
	const kept: PostVersion[] = [];
	for (const version of sorted) {
		const last = kept.at(-1);
		if (last && last.content === version.content && (last.title ?? '') === (version.title ?? '') && (last.summary ?? '') === (version.summary ?? '')) {
			// The same words: keep when they were last written, the first time.
			continue;
		}
		kept.push(version);
	}
	return kept;
}

/** One change of a draft's document, as Automerge decodes it. */
export interface DocumentChange { hash: string; time: number; deps: string[] }

/** How long a pause in writing starts a new version of a draft: five minutes. */
export const SITTING_GAP = 5 * 60;

/**
 * A draft's changes, in the order the document holds them, cut into sittings: a pause of
 * `gap` seconds or more starts the next. Each sitting is a version, named by the document's
 * heads once its last change was made (the changes so far that no later one builds on).
 * Changes without a time (0) join the sitting they fall in.
 */
export function sittings(changes: DocumentChange[], gap = SITTING_GAP): { heads: string[]; time: number }[] {
	const result: { heads: string[]; time: number }[] = [];
	const heads = new Set<string>();
	let last = 0;
	changes.forEach((change, index) => {
		for (const dep of change.deps) heads.delete(dep);
		heads.add(change.hash);
		const time = change.time || last;
		const next = changes[index + 1];
		const nextTime = next?.time || time;
		if (!next || nextTime - time >= gap) result.push({ heads: [...heads].sort(), time });
		last = time;
	});
	return result;
}

/** A version's moment in words, for the slider: "6 Dec 2026, 14:32". */
export function versionLabel(at: string, timeZone?: string): string {
	const date = new Date(at);
	if (Number.isNaN(date.getTime())) return at;
	try {
		return new Intl.DateTimeFormat('en-GB', { timeZone, day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(date);
	} catch {
		return date.toISOString().slice(0, 16).replace('T', ' ');
	}
}
