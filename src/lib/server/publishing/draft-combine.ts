import { combineDrafts, type Combined } from '../../draft-combine';
import { ProtocolError } from './auth';
import type { createDraftStore, StoredDraft } from './composer';
import type { Json } from './document';
import { draftTitle } from './draft-file';
import type { createHubDraftStore } from './drafts-hub';

type Store = ReturnType<typeof createDraftStore> | ReturnType<typeof createHubDraftStore>;

/** What combining two drafts gives, as the question before it shows it. */
export interface CombinePreview { kind: string; title: string; tags: string[]; notes: string[] }

async function readBoth(store: Store, into: string, from: string): Promise<{ into: StoredDraft; from: StoredDraft; combined: Combined }> {
	const [first, second] = await Promise.all([store.read(into), store.read(from)]);
	if (!first || !second) throw new ProtocolError(404, 'invalid_request', 'One of these drafts was published or deleted elsewhere.');
	if (first.draft.id === second.draft.id) throw new ProtocolError(400, 'invalid_request', 'A draft can’t be combined with itself.');
	return { into: first, from: second, combined: combineDrafts(first.draft, second.draft) };
}

const previewOf = ({ kind, fields, notes }: Combined): CombinePreview => ({
	kind, title: draftTitle(kind, fields), notes, tags: (fields.category ?? '').split(',').map(tag => tag.trim()).filter(Boolean)
});

export async function previewCombine(store: Store, into: string, from: string): Promise<CombinePreview> {
	return previewOf((await readBoth(store, into, from)).combined);
}

/** Front matter the composer has no field for, from both: the first's stands, files kept beside either draft stay. */
function bothExtras(first: Record<string, Json> | undefined, second: Record<string, Json> | undefined): Record<string, Json> | undefined {
	const files = [first, second].flatMap(extra => Array.isArray(extra?.attachments) ? extra.attachments : []);
	const extra = { ...second, ...first, ...(files.length ? { attachments: files } : {}) };
	return Object.keys(extra).length ? extra : undefined;
}

/**
 * Adds draft `from` to the end of draft `into`, then deletes `from`. The combined draft is saved
 * first, so a failure can leave the words twice but never lose them; `kept` says the second draft
 * could not be deleted.
 */
export async function combineStoredDrafts(store: Store, into: string, from: string): Promise<CombinePreview & { id: string; from: string; kept: boolean }> {
	const both = await readBoth(store, into, from);
	const extra = bothExtras(both.into.draft.extra, both.from.draft.extra);
	const existing: StoredDraft = { ...both.into, draft: { ...both.into.draft, ...(extra ? { extra } : {}) } };
	const saved = await store.save(both.combined.kind, both.combined.fields, existing, both.into.sha);
	let kept = false;
	try { await store.remove(both.from); }
	catch (cause) { kept = true; console.error('Combined draft could not be removed:', cause); }
	return { ...previewOf(both.combined), id: saved.id, from: both.from.draft.id, kept };
}
