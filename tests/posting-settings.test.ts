import { describe, expect, test } from 'bun:test';
import { DEFAULT_POSTING_SETTINGS, parsePostingSettings } from '../src/lib/posting-settings';
import { readPostingSettings, writePostingSettings } from '../src/lib/server/publishing/posting-settings';

/** Enough of an R2 bucket to hold one file. */
function bucket(start?: string) {
	const files = new Map<string, string>(start === undefined ? [] : [['private/settings/posting.json', start]]);
	return {
		files,
		get: async (key: string) => (files.has(key) ? { json: async () => JSON.parse(files.get(key)!) } : null),
		put: async (key: string, body: string) => { files.set(key, body); }
	} as unknown as R2Bucket & { files: Map<string, string> };
}

describe('posting settings', () => {
	test('new posts start in Markdown unless another format is chosen', () => {
		expect(DEFAULT_POSTING_SETTINGS.format).toBe('markdown');
		expect(parsePostingSettings(undefined)).toEqual({ format: 'markdown' });
		expect(parsePostingSettings({ format: 'rtf' })).toEqual({ format: 'markdown' });
		expect(parsePostingSettings({ format: 'text' })).toEqual({ format: 'text' });
		expect(parsePostingSettings({ format: 'html' })).toEqual({ format: 'html' });
	});
	test('nothing stored, no bucket or a broken file all read as the default', async () => {
		expect(await readPostingSettings(undefined)).toEqual({ format: 'markdown' });
		expect(await readPostingSettings(bucket())).toEqual({ format: 'markdown' });
		expect(await readPostingSettings(bucket('{'))).toEqual({ format: 'markdown' });
	});
	test('a saved choice is read back', async () => {
		const state = bucket();
		await writePostingSettings(state, { format: 'text' });
		expect(await readPostingSettings(state)).toEqual({ format: 'text' });
	});
});
