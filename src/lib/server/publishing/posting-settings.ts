import { DEFAULT_POSTING_SETTINGS, parsePostingSettings, type PostingSettings } from '$lib/posting-settings';

/* Under `private/` in the publishing-state bucket, beside the other owner-only state. */
const KEY = 'private/settings/posting.json';

/** The owner's posting settings; the defaults where nothing is stored or the bucket is missing. */
export async function readPostingSettings(bucket: R2Bucket | undefined): Promise<PostingSettings> {
	if (!bucket) return { ...DEFAULT_POSTING_SETTINGS };
	try {
		const object = await bucket.get(KEY);
		return parsePostingSettings(object ? await object.json() : undefined);
	} catch (cause) {
		console.error('Posting settings read error:', cause);
		return { ...DEFAULT_POSTING_SETTINGS };
	}
}

export async function writePostingSettings(bucket: R2Bucket, settings: PostingSettings): Promise<void> {
	await bucket.put(KEY, JSON.stringify(settings), { httpMetadata: { contentType: 'application/json' } });
}
