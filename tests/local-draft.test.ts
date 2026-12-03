import { describe, expect, test } from 'bun:test';
import { autosaver, blankFields, composerKey, dropLocalDraft, editorKey, markSent, NEW_POST, pruneComposerDrafts, readLocalDraft, sentAccepted, takeSent, writeLocalDraft } from '../src/lib/local-draft';

/** A stand-in for the browser's storage. */
function storage(full = false) {
	const items = new Map<string, string>();
	return {
		items,
		get length() { return items.size; },
		key: (index: number) => [...items.keys()][index] ?? null,
		getItem: (key: string) => items.get(key) ?? null,
		setItem: (key: string, value: string) => { if (full) throw new Error('QuotaExceededError'); items.set(key, value); },
		removeItem: (key: string) => void items.delete(key)
	};
}

describe('what is being written, kept in the browser', () => {
	test('a new post comes back as it was left, with its type', () => {
		const store = storage();
		expect(writeLocalDraft(NEW_POST, { content: 'Half a thought', photo: ['/a.jpg'] }, { kind: 'note' }, store)).toBe(true);
		const kept = readLocalDraft<{ content: string; photo: string[] }>(composerKey(), undefined, store);
		expect(kept?.fields).toEqual({ content: 'Half a thought', photo: ['/a.jpg'] });
		expect(kept?.kind).toBe('note');
		expect(Number.isNaN(Date.parse(kept!.at))).toBe(false);
	});

	test('a copy of a draft is dropped once the server holds a newer version', () => {
		const store = storage();
		writeLocalDraft(composerKey('abc'), { content: 'Edited here' }, { base: 'sha-1' }, store);
		expect(readLocalDraft(composerKey('abc'), 'sha-1', store)?.fields).toEqual({ content: 'Edited here' });
		expect(readLocalDraft(composerKey('abc'), 'sha-2', store)).toBeUndefined();
		expect(store.items.size).toBe(0);
	});

	test('a post and the same post on a pull request are kept apart', () => {
		expect(editorKey('/2026/12/03/a/')).not.toBe(editorKey('/2026/12/03/a/', 21));
		expect(composerKey('abc')).not.toBe(composerKey());
	});

	test('something unreadable is cleared instead of opened', () => {
		const store = storage();
		store.items.set('local-draft:new', '{"at":');
		expect(readLocalDraft(NEW_POST, undefined, store)).toBeUndefined();
		store.items.set('local-draft:new', '"words"');
		expect(readLocalDraft(NEW_POST, undefined, store)).toBeUndefined();
		expect(store.items.size).toBe(0);
	});

	test('storage that is missing or full never throws', () => {
		expect(writeLocalDraft(NEW_POST, { content: 'x' }, {}, storage(true))).toBe(false);
		expect(writeLocalDraft(NEW_POST, { content: 'x' }, {}, undefined)).toBe(false);
		expect(readLocalDraft(NEW_POST, undefined, undefined)).toBeUndefined();
		dropLocalDraft(NEW_POST, undefined);
		markSent({ key: NEW_POST, from: 'https://example.com/new/note/' }, undefined);
		expect(takeSent(undefined)).toBeUndefined();
	});

	test('copies of drafts the server no longer lists are dropped, and nothing else', () => {
		const store = storage();
		writeLocalDraft(composerKey('kept'), { content: 'a' }, {}, store);
		writeLocalDraft(composerKey('published'), { content: 'b' }, {}, store);
		writeLocalDraft(NEW_POST, { content: 'c' }, {}, store);
		writeLocalDraft(editorKey('/2026/12/03/a/'), { content: 'd' }, {}, store);
		store.items.set('owner-signed-in', '1');
		pruneComposerDrafts(['kept'], store);
		expect([...store.items.keys()].sort()).toEqual(['local-draft:draft:kept', 'local-draft:new', 'local-draft:post:/2026/12/03/a/', 'owner-signed-in']);
	});
});

describe('a form that was sent', () => {
	const note = 'https://example.com/new/note/';

	test('is noted once, for the page that answers', () => {
		const store = storage();
		markSent({ key: NEW_POST, from: note }, store);
		expect(takeSent(store)).toEqual({ key: NEW_POST, from: note });
		expect(takeSent(store)).toBeUndefined();
	});

	test('counts as accepted when the answer says saved or published', () => {
		expect(sentAccepted({ key: NEW_POST, from: note }, { href: `${note}?draft=abc&saved=1`, base: 'sha-1' })).toBe(true);
		expect(sentAccepted({ key: NEW_POST, from: note }, { href: `${note}?published=https%3A%2F%2Fexample.com%2Fa` })).toBe(true);
		// Publishing a second post from the page that reported the first.
		expect(sentAccepted({ key: NEW_POST, from: `${note}?published=a` }, { href: `${note}?published=b` })).toBe(true);
		// Saving a draft again from the page that reported its last save: same address, newer version.
		expect(sentAccepted({ key: 'draft:abc', from: `${note}?draft=abc&saved=1`, base: 'sha-1' }, { href: `${note}?draft=abc&saved=1`, base: 'sha-2' })).toBe(true);
	});

	test('does not count when the server refused it or it never arrived', () => {
		expect(sentAccepted({ key: NEW_POST, from: note }, { href: `${note}?/submit` })).toBe(false);
		expect(sentAccepted({ key: NEW_POST, from: note }, { href: note })).toBe(false);
		// Back to the sending page after a send that went nowhere.
		expect(sentAccepted({ key: 'draft:abc', from: `${note}?draft=abc&saved=1`, base: 'sha-1' }, { href: `${note}?draft=abc&saved=1`, base: 'sha-1' })).toBe(false);
		expect(sentAccepted({ key: NEW_POST, from: `${note}?published=a` }, { href: `${note}?published=a` })).toBe(false);
		expect(sentAccepted({ key: NEW_POST, from: note }, { href: 'not an address' })).toBe(false);
	});
});

describe('an empty form', () => {
	test('leaves nothing to keep, whatever its choices', () => {
		expect(blankFields({})).toBe(true);
		expect(blankFields({ content: '  \n', format: 'markdown', 'read-status': 'finished', rsvp: 'yes', 'syndicate-to': ['https://example.com/bluesky'], children: [''], photo: [], legs: [] })).toBe(true);
		expect(blankFields({ legs: [{ 'transit-type': 'air', operator: '', number: '', origin: '', destination: '', departure: '', arrival: '' }] })).toBe(true);
	});

	test('anything written or attached is worth keeping', () => {
		expect(blankFields({ content: 'a' })).toBe(false);
		expect(blankFields({ 'bookmark-of': 'https://example.com/' })).toBe(false);
		expect(blankFields({ photo: ['/a.jpg'] })).toBe(false);
		expect(blankFields({ legs: [{ 'transit-type': 'air', operator: '', number: '', origin: 'JFK', destination: '', departure: '', arrival: '' }] })).toBe(false);
	});
});

describe('saving a moment after the last change', () => {
	const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

	test('runs once for a burst of changes', async () => {
		let saves = 0;
		const keep = autosaver(() => void saves++, 10);
		keep.touch(); keep.touch(); keep.touch();
		expect(saves).toBe(0);
		await wait(30);
		expect(saves).toBe(1);
	});

	test('flush saves at once, and only when something is waiting', async () => {
		let saves = 0;
		const keep = autosaver(() => void saves++, 10);
		keep.flush();
		expect(saves).toBe(0);
		keep.touch(); keep.flush();
		expect(saves).toBe(1);
		await wait(30);
		expect(saves).toBe(1);
		keep.touch(); keep.cancel();
		await wait(30);
		expect(saves).toBe(1);
	});
});
