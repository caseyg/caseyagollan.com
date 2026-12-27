import * as Automerge from '@automerge/automerge';
import { isComposerKind, type ComposerFields, type ComposerKind } from '../../composer-kinds';
import { ProtocolError } from './auth';
import { withName, type createDraftStore, type DraftListing, type DraftSummary, type StoredDraft } from './composer';
import type { Json } from './document';
import { draftFromFront, draftTitle, draftToFront, type Draft } from './draft-file';

/*
 * Composer drafts on the Otso drafts hub (otso-run/otso, packages/otso-drafts-hub): each draft
 * is an Automerge document that every device edits, merged character by character, and the
 * hub commits its Markdown to the drafts repository once edits pause. The site is one more
 * device: it reads a draft's document, writes the form as the smallest change against the
 * version the page opened, and sends that change, so edits made elsewhere meanwhile are kept.
 *
 * The document's fields, as every Otso writer lays them out: `id` (the draft's UUID), `type`
 * and every string in `meta` are scalar strings; `title` and `body` are text; `meta` holds every
 * other front matter key; `created` and `modified` are milliseconds; `deleted` is a boolean;
 * `position` is where the draft was moved to in Casey's own order of drafts, a number that
 * leaves `modified` alone, so moving a draft isn't an edit.
 */

export interface DraftDoc {
	id?: string | Automerge.ImmutableString;
	type?: string | Automerge.ImmutableString;
	title?: string | Automerge.ImmutableString;
	body?: string | Automerge.ImmutableString;
	meta?: Record<string, unknown>;
	created?: number;
	modified?: number;
	deleted?: boolean;
	/** Where the draft is in Casey's own order once it was moved there: milliseconds, highest first (`src/lib/draft-order.ts`). */
	position?: number;
}
type Doc = Automerge.Doc<DraftDoc>;

export interface HubSummary { id: string; type: string; title: string; modified: number; deleted: boolean; heads: string[] }

export interface DraftsHubConfig {
	/** The hub's address, such as https://drafts.caseyagollan.com. */
	url: string;
	/** A service binding to the hub's Worker; requests go to the address when there is none. */
	fetch?: (request: Request) => Promise<Response>;
	/** A token the hub accepts: the site's own, with the `create` scope. */
	token: () => Promise<string>;
}

type GitHubStore = ReturnType<typeof createDraftStore>;
interface Dependencies { now?: () => Date; uuid?: () => string }

export const HUB_DRAFT_ID = /^[0-9A-F]{8}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{12}$/;
/** Files that are the site's own (dated Markdown, or JSON from before), which the site may remove once the hub has them. */
const SITE_FILE = /^(?:\d{4}-\d{2}-\d{2}-.+|\d{8}-[a-z0-9]{8})\.(?:md|json)$/;
const KEPT_OUT = new Set(['type', 'title', 'created', 'updated']);

const str = (value: unknown): string => value === undefined || value === null ? '' : String(value);
const sameJSON = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const iso = (ms: number | undefined) => typeof ms === 'number' && Number.isFinite(ms) && ms > 0 ? new Date(ms).toISOString() : '';

/** The 8 characters a file name ends with, which name its draft: the first 8 of the draft's UUID for the apps and the hub. */
export function fileKey(file: string): string | undefined {
	return file.replace(/\.(?:md|json)$/, '').match(/-([0-9a-f]{8})$/i)?.[1]?.toLowerCase();
}

/** The hub's fields of a composer draft. */
export function hubFields(draft: Draft): { type: string; title: string; body: string; meta: Record<string, Json> } {
	const { front, body } = draftToFront(draft);
	const meta = Object.fromEntries(Object.entries(front).filter(([key]) => !KEPT_OUT.has(key)));
	return { type: draft.kind, title: str(front.title), body, meta };
}

/** A hub document as a composer draft. Throws when the composer can't open it. */
export function draftFromDoc(doc: Doc, id: string): Draft {
	const meta = (doc.meta ? JSON.parse(JSON.stringify(doc.meta)) : {}) as Record<string, Json>;
	const front: Record<string, Json> = { ...Object.fromEntries(Object.entries(meta).filter(([key]) => !KEPT_OUT.has(key))), type: str(doc.type) || 'note' };
	if (str(doc.title)) front.title = str(doc.title);
	const draft = draftFromFront(str(doc.id) || id, front, str(doc.body));
	const created = iso(doc.created), updated = iso(doc.modified) || created;
	return { ...draft, id, created, updated };
}

/** Where a draft stands in Casey's own order: where it was moved to, else when it was made. */
export function placeOf(doc: Doc): number | undefined {
	const at = (value: unknown) => typeof value === 'number' && Number.isFinite(value) ? value : undefined;
	return at(doc.position) ?? (at(doc.created) && doc.created! > 0 ? doc.created : undefined);
}

/** A hub document as a line of the drafts list, or nothing when the list leaves it out (deleted, posted, an app's pending edits to a post). */
export function summaryFromDoc(doc: Doc, id: string): DraftSummary | null {
	if (doc.deleted === true) return null;
	let draft: Draft;
	try { draft = draftFromDoc(doc, id); }
	catch {
		const type = str(doc.type) || 'note';
		if (!isComposerKind(type)) return null;
		return { id, kind: type, title: str(doc.title) || draftTitle(type, {}), updated: iso(doc.modified), ...placed(doc) };
	}
	// Pending edits to a published post are an app's business, as on GitHub.
	if (draft.extra?.edits) return null;
	return { id, kind: draft.kind, title: draft.title, ...withName(draft.fields), updated: iso(doc.modified) || draft.updated, ...hubTags(draft.fields.category), ...placed(doc) };
}

const placed = (doc: Doc) => { const position = placeOf(doc); return position === undefined ? {} : { position }; };

/** Strings as scalars, everything else as it is, the way the apps store `meta`. */
function scalars(value: Json): unknown {
	if (typeof value === 'string') return new Automerge.ImmutableString(value);
	if (Array.isArray(value)) return value.map(scalars);
	if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, scalars(item)]));
	return value;
}

/**
 * Writes the draft's fields into its document as the smallest change from the document as it
 * stood at `base` (the version the form was opened at), so text typed elsewhere since then is
 * merged in rather than undone. A new document gets its id, type and created time in its first
 * change, as the hub expects. Returns the same document when nothing differs.
 */
export function applyDraft(doc: Doc, id: string, draft: Draft, base: string[] | undefined, now: number): Doc {
	const fields = hubFields(draft);
	const fresh = Automerge.getHeads(doc).length === 0;
	let scope = fresh ? undefined : base?.length ? base : undefined;
	let before: Doc = doc;
	if (scope) {
		try { before = Automerge.view(doc, scope); }
		catch { scope = undefined; }
	}
	const meta = (before.meta ? JSON.parse(JSON.stringify(before.meta)) : {}) as Record<string, Json>;
	const changedMeta = [...new Set([...Object.keys(meta), ...Object.keys(fields.meta)])].filter(key => !sameJSON(meta[key], fields.meta[key]));
	const differs = (key: 'title' | 'body') => str(before[key]) !== fields[key];
	if (!fresh && !doc.deleted && str(before.type) === fields.type && !differs('title') && !differs('body') && !changedMeta.length) return doc;
	const options = { message: 'Edit on caseyagollan.com', time: Math.floor(now / 1000) };
	const edit = (target: DraftDoc) => {
		if (fresh) {
			target.id = new Automerge.ImmutableString(id);
			target.created = draft.created && Number.isFinite(Date.parse(draft.created)) ? Date.parse(draft.created) : now;
		}
		if (fresh || str(before.type) !== fields.type) target.type = new Automerge.ImmutableString(fields.type);
		for (const key of ['title', 'body'] as const) {
			if (!fresh && !differs(key)) continue;
			if (typeof before[key] === 'string') Automerge.updateText(target, [key], fields[key]);
			else target[key] = fields[key];
		}
		if (!target.meta) target.meta = {};
		for (const key of fresh ? Object.keys(fields.meta) : changedMeta) {
			if (fields.meta[key] === undefined) delete target.meta[key];
			else target.meta[key] = scalars(fields.meta[key]);
		}
		if (doc.deleted === true || fresh) target.deleted = false;
		target.modified = now;
	};
	if (!scope) return Automerge.change(doc, options, edit);
	// Changes at `base` are concurrent with whatever reached the document since, and merge with it.
	let result = Automerge.changeAt(doc, scope, options, edit).newDoc;
	if (doc.deleted === true && result.deleted === true) result = Automerge.change(result, options, target => { target.deleted = false; });
	return result;
}

/** The draft's version for the form: its document's heads. */
export const version = (doc: Doc) => [...Automerge.getHeads(doc)].sort().join('.');
const scopeOf = (value: string | undefined) => value?.split('.').filter(head => /^[0-9a-f]{64}$/.test(head)) ?? [];

export function hubClient(config: DraftsHubConfig) {
	const base = config.url.replace(/\/+$/, '');
	const call = async (path: string, init: RequestInit & { accept: string }) => {
		const headers = new Headers({ Authorization: `Bearer ${await config.token()}`, Accept: init.accept, 'User-Agent': 'caseyagollan-publishing' });
		if (init.body) headers.set('Content-Type', 'application/octet-stream');
		const request = new Request(base + path, { method: init.method ?? 'GET', headers, body: init.body, signal: AbortSignal.timeout(10000) });
		let response: Response;
		try { response = await (config.fetch ? config.fetch(request) : fetch(request)); }
		catch { throw new ProtocolError(503, 'temporarily_unavailable', 'The drafts hub could not be reached.'); }
		if (response.status === 401 || response.status === 403) throw new ProtocolError(503, 'temporarily_unavailable', 'The drafts hub did not accept the site’s sign-in.');
		if (response.status >= 500) throw new ProtocolError(503, 'temporarily_unavailable', 'The drafts hub is unavailable.');
		return response;
	};
	const failed = (response: Response) => new ProtocolError(503, 'temporarily_unavailable', `The drafts hub answered ${response.status}.`);
	return {
		async list(): Promise<HubSummary[]> {
			const response = await call('/v1/drafts', { accept: 'application/json' });
			if (!response.ok) throw failed(response);
			const value = await response.json().catch(() => ({})) as { drafts?: HubSummary[] };
			return (Array.isArray(value.drafts) ? value.drafts : []).filter(item => typeof item?.id === 'string').map(item => ({ ...item, id: item.id.toUpperCase() }));
		},
		async markdown(id: string): Promise<string | null> {
			const response = await call(`/v1/drafts/${id}`, { accept: 'text/markdown' });
			if (response.status === 404) return null;
			if (!response.ok) throw failed(response);
			return response.text();
		},
		async document(id: string): Promise<Uint8Array | null> {
			const response = await call(`/v1/drafts/${id}`, { accept: 'application/octet-stream' });
			if (response.status === 404) return null;
			if (!response.ok) throw failed(response);
			return new Uint8Array(await response.arrayBuffer());
		},
		/** Sends changes; the hub merges them and answers with the merged document. */
		async merge(id: string, changes: Uint8Array): Promise<Uint8Array> {
			const response = await call(`/v1/drafts/${id}`, { method: 'POST', accept: 'application/octet-stream', body: changes as Uint8Array<ArrayBuffer> });
			if (!response.ok) throw failed(response);
			return new Uint8Array(await response.arrayBuffer());
		},
		async remove(id: string): Promise<void> {
			const response = await call(`/v1/drafts/${id}`, { method: 'DELETE', accept: '*/*' });
			if (!response.ok && response.status !== 404) throw failed(response);
		}
	};
}

/**
 * The composer's drafts with the hub in charge: the same calls as the GitHub store. Files in the
 * drafts folder that the hub doesn't hold yet (the site's own from before, or an app's that
 * never reached the hub) are listed and opened from GitHub, and move to the hub when saved,
 * keeping their 8-character name so the hub's snapshot replaces the app's file.
 */
export function createHubDraftStore(hub: ReturnType<typeof hubClient>, github: GitHubStore, dependencies: Dependencies = {}) {
	const now = () => (dependencies.now?.() ?? new Date()).getTime();
	const uuid = () => (dependencies.uuid?.() ?? crypto.randomUUID()).toUpperCase();

	async function loadHub(id: string): Promise<Doc | null> {
		const bytes = await hub.document(id);
		if (!bytes) return null;
		try { return Automerge.load<DraftDoc>(bytes); }
		catch { throw new ProtocolError(503, 'temporarily_unavailable', 'The drafts hub sent a draft that could not be read.'); }
	}

	async function readHub(id: string): Promise<StoredDraft | null> {
		const bytes = await hub.document(id);
		if (!bytes) return null;
		let doc: Doc;
		try { doc = Automerge.load<DraftDoc>(bytes); }
		catch { throw new ProtocolError(503, 'temporarily_unavailable', 'The drafts hub sent a draft that could not be read.'); }
		if (doc.deleted === true) return null;
		try { return { draft: draftFromDoc(doc, id), sha: version(doc), file: '', document: bytes }; }
		catch { throw new ProtocolError(422, 'invalid_request', 'This draft is not in a format the composer can open.'); }
	}

	return {
		async read(id: string): Promise<StoredDraft | null> {
			if (HUB_DRAFT_ID.test(id.toUpperCase())) return readHub(id.toUpperCase());
			const found = await github.read(id);
			if (!found) return null;
			// A file the hub has since taken over opens as the hub's draft.
			const key = fileKey(found.file);
			// With the hub out of reach the file opens as it is: its snapshot of the draft.
			const moved = key ? (await hub.list().catch(() => [] as HubSummary[])).find(item => !item.deleted && item.id.slice(0, 8).toLowerCase() === key) : undefined;
			return moved ? (await readHub(moved.id).catch(() => null)) ?? found : found;
		},
		/**
		 * Every draft, last saved first. When the hub can't be reached the drafts folder is listed
		 * instead, where the hub keeps a Markdown snapshot of each draft, so the list is never empty
		 * because of the hub; `unavailable` then says why. Only the folder failing too throws.
		 */
		async list(): Promise<DraftListing> {
			let summaries: HubSummary[];
			try { summaries = await hub.list(); }
			catch (cause) {
				const why = cause instanceof Error ? cause.message : 'The drafts hub could not be reached.';
				console.error('Drafts hub list failed; listing the drafts folder instead:', why);
				return Object.assign(await github.list(), { unavailable: why });
			}
			const files = await github.names().catch(() => [] as string[]);
			const held = new Set(summaries.map(item => item.id.slice(0, 8).toLowerCase()));
			const live = summaries.filter(item => !item.deleted).sort((a, b) => b.modified - a.modified).slice(0, 100);
			const fromHub = await Promise.all(live.map(async item => {
				try {
					const doc = await loadHub(item.id);
					const line = doc && summaryFromDoc(doc, item.id);
					return line ? [line] : [];
				} catch {
					if (!isComposerKind(item.type)) return [];
					return [{ id: item.id, kind: item.type as ComposerKind, title: item.title || draftTitle(item.type as ComposerKind, {}), updated: iso(item.modified) }];
				}
			}));
			const leftover = files.some(file => !held.has(fileKey(file) ?? '')) ? await github.list(file => held.has(fileKey(file) ?? '')).catch(() => []) : [];
			return [...fromHub.flat(), ...leftover].sort((a, b) => b.updated.localeCompare(a.updated));
		},
		/**
		 * `existing` is the draft as read; `base` is the version the form opened (`sha`), which
		 * the change is written against. A draft from GitHub gets a hub id that keeps its file's
		 * 8 characters, and the site's own file is removed once the hub has it.
		 */
		async save(kind: ComposerKind, fields: ComposerFields, existing?: StoredDraft, base?: string): Promise<{ id: string; sha: string }> {
			const time = now(), stamp = new Date(time).toISOString();
			const onHub = !!existing?.document;
			const key = existing && !onHub ? fileKey(existing.file) : undefined;
			const id = onHub ? existing!.draft.id : key ? `${key.toUpperCase()}${uuid().slice(8)}` : uuid();
			const draft: Draft = { id, kind, created: existing?.draft.created || stamp, updated: stamp, title: draftTitle(kind, fields), fields, ...(existing?.draft.extra ? { extra: existing.draft.extra } : {}) };
			const current = onHub ? Automerge.load<DraftDoc>(existing!.document!) : Automerge.init<DraftDoc>();
			const next = applyDraft(current, id, draft, onHub ? scopeOf(base) : undefined, time);
			if (next === current && onHub) return { id, sha: version(current) };
			const changes = onHub ? Automerge.saveSince(next, Automerge.getHeads(current)) : Automerge.save(next);
			if (changes.byteLength > 512 * 1024) throw new ProtocolError(422, 'invalid_request', 'The draft is too large to save.');
			const merged = Automerge.load<DraftDoc>(await hub.merge(id, changes));
			if (existing && !onHub && SITE_FILE.test(existing.file)) {
				await github.removeFile(existing.file, existing.sha, `Remove draft moved to the drafts hub: ${draft.title}`).catch(() => {});
			}
			return { id, sha: version(merged) };
		},
		async remove(stored: StoredDraft): Promise<void> {
			if (stored.document) await hub.remove(stored.draft.id);
			else await github.remove(stored);
		},
		/** One hub draft as the list shows it, read fresh: for the drafts page as other devices change drafts. Null when it's gone from the list. */
		async summary(id: string): Promise<DraftSummary | null> {
			if (!HUB_DRAFT_ID.test(id.toUpperCase())) return null;
			const doc = await loadHub(id.toUpperCase());
			return doc ? summaryFromDoc(doc, id.toUpperCase()) : null;
		},
		/**
		 * Moves drafts in Casey's own order: writes each one's new `position` and nothing else, the
		 * way the apps do, so `modified` stays and a move elsewhere at the same time is kept too.
		 */
		async place(positions: Record<string, number>): Promise<void> {
			const time = now();
			await Promise.all(Object.entries(positions).map(async ([raw, position]) => {
				const id = raw.toUpperCase();
				if (!HUB_DRAFT_ID.test(id) || !Number.isFinite(position)) return;
				const doc = await loadHub(id);
				if (!doc || doc.deleted === true || doc.position === position) return;
				const next = Automerge.change(doc, { message: 'Move on caseyagollan.com', time: Math.floor(time / 1000) }, target => {
					(target as Record<string, unknown>).position = new Automerge.Float64(position);
				});
				await hub.merge(id, Automerge.saveSince(next, Automerge.getHeads(doc)));
			}));
		}
	};
}

/** A draft's tags for its summary, only when it has some. */
function hubTags(category: string | undefined): { tags?: string[] } {
	const tags = (category ?? '').split(',').map(tag => tag.trim().replace(/^#/, '')).filter(Boolean);
	return tags.length ? { tags } : {};
}
