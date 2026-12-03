/**
 * What is being written in the composer or the post editor, kept in this browser as it is typed,
 * so a closed tab, a reload or a deploy never costs words that were not yet saved to the server.
 *
 * One copy per thing being written: the new post not yet saved anywhere (`NEW_POST`, whatever its
 * type), each composer draft (`composerKey`), each post open in the post editor (`editorKey`).
 * A copy of something the server holds remembers the version it was started from (`base`: the
 * draft's sha, the post's revision) and is thrown away once the server's version has moved on,
 * which is also how a copy goes after a save. Nothing here leaves the device.
 */
import type { ComposerFields, LegFields } from './composer-kinds';

const PREFIX = 'local-draft:';
const SENT = 'local-draft-sent';

/** The new post that has not been saved as a draft or published. */
export const NEW_POST = 'new';
export const composerKey = (draftId?: string) => (draftId ? `draft:${draftId}` : NEW_POST);
/** `base` is the post's address; a post read from a pull request is a different text at the same address. */
export const editorKey = (base: string, pull?: number) => `post:${base}${pull ? `?pr=${pull}` : ''}`;

export interface LocalDraft<Fields> {
	/** When it was last written. */
	at: string;
	/** The server's version it was started from, when the server has one. */
	base?: string;
	/** The composer's post type. */
	kind?: string;
	fields: Fields;
}

type Store = Pick<Storage, 'getItem' | 'setItem' | 'removeItem' | 'key' | 'length'>;
/** Storage can be missing or refuse (private windows, blocked site data); writing then carries on unsaved. */
function local(): Store | undefined { try { return globalThis.localStorage; } catch { return undefined; } }
function session(): Store | undefined { try { return globalThis.sessionStorage; } catch { return undefined; } }

/**
 * The copy kept under `key`. With `base`, a copy started from another version of the server's
 * text is dropped and nothing is answered: the server's has been saved since.
 */
export function readLocalDraft<Fields>(key: string, base?: string, store = local()): LocalDraft<Fields> | undefined {
	try {
		const raw = store?.getItem(PREFIX + key);
		if (!raw) return undefined;
		const draft = JSON.parse(raw) as LocalDraft<Fields>;
		if (!draft || typeof draft !== 'object' || !draft.fields || typeof draft.fields !== 'object') throw new Error('Not a draft');
		if (base !== undefined && draft.base !== base) { store?.removeItem(PREFIX + key); return undefined; }
		return draft;
	} catch {
		try { store?.removeItem(PREFIX + key); } catch { /* Nothing to be done. */ }
		return undefined;
	}
}

export function writeLocalDraft<Fields>(key: string, fields: Fields, details: { base?: string; kind?: string } = {}, store = local()): boolean {
	try {
		if (!store) return false;
		store.setItem(PREFIX + key, JSON.stringify({ at: new Date().toISOString(), ...details, fields } satisfies LocalDraft<Fields>));
		return true;
	} catch { return false; }
}

export function dropLocalDraft(key: string, store = local()): void {
	try { store?.removeItem(PREFIX + key); } catch { /* Nothing to be done. */ }
}

/** Drops copies of composer drafts the server no longer lists: published or deleted, here or elsewhere. */
export function pruneComposerDrafts(ids: Iterable<string>, store = local()): void {
	try {
		if (!store) return;
		const kept = new Set([...ids].map(id => PREFIX + composerKey(id)));
		const gone: string[] = [];
		for (let index = 0; index < store.length; index++) {
			const name = store.key(index);
			if (name?.startsWith(`${PREFIX}draft:`) && !kept.has(name)) gone.push(name);
		}
		for (const name of gone) store.removeItem(name);
	} catch { /* Nothing to be done. */ }
}

/** A copy whose form was sent: from which page, and the server's version it was started from. */
export interface Sent { key: string; from: string; base?: string }

/**
 * Saving and publishing are ordinary form posts, so the page that answers is a new one. The page
 * that sends notes which copy went (`markSent`) and the page that answers takes the note
 * (`takeSent`) and drops the copy only when it can see the post was accepted (`sentAccepted`).
 */
export function markSent(sent: Sent, store = session()): void {
	try { store?.setItem(SENT, JSON.stringify(sent)); } catch { /* The copy is simply kept. */ }
}
export function takeSent(store = session()): Sent | undefined {
	try {
		const raw = store?.getItem(SENT);
		store?.removeItem(SENT);
		const sent = raw ? JSON.parse(raw) as Sent : undefined;
		return sent && typeof sent.key === 'string' && typeof sent.from === 'string' ? sent : undefined;
	} catch { return undefined; }
}
/**
 * Whether the page now open is the server's answer to an accepted save or publish: it says so in
 * its address, and it is not simply the sending page come back to (a send that never arrived, then
 * Back), which has the same address and the same version of the draft.
 */
export function sentAccepted(sent: Sent, now: { href: string; base?: string }): boolean {
	let query: URLSearchParams;
	try { query = new URL(now.href).searchParams; } catch { return false; }
	if (!query.has('saved') && !query.has('published')) return false;
	return now.href !== sent.from || now.base !== sent.base;
}

/** Fields that hold a choice the form always makes, not something written. */
const CHOICES = new Set(['format', 'rsvp', 'read-status', 'syndicate-to']);
const written = (value: string | string[] | LegFields[] | undefined): boolean =>
	typeof value === 'string' ? !!value.trim()
		: Array.isArray(value) && value.some(item => (typeof item === 'string' ? !!item.trim() : Object.entries(item).some(([key, part]) => key !== 'transit-type' && !!part.trim())));

/** Whether the composer's form holds nothing worth keeping: an empty form leaves no copy behind. */
export function blankFields(fields: ComposerFields): boolean {
	return !Object.entries(fields).some(([key, value]) => !CHOICES.has(key) && written(value));
}

/**
 * Runs `save` a moment after the last `touch`, and at once on `flush` (the page being hidden or
 * left, a form about to be sent). `cancel` forgets a save that is waiting.
 */
export function autosaver(save: () => void, wait = 400) {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const cancel = () => { if (timer !== undefined) clearTimeout(timer); timer = undefined; };
	const flush = () => { if (timer === undefined) return; cancel(); save(); };
	const touch = () => { cancel(); timer = setTimeout(() => { timer = undefined; save(); }, wait); };
	return { touch, flush, cancel };
}
