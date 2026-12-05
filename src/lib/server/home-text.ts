import { cleanTelescope } from '$lib/telescope';

/* Public: the homepage shows it to everyone. Markdown, as written. */
const KEY = 'home/text.md';

/** The homepage text Casey saved, or null where none is saved or the bucket is missing. */
export async function readHomeText(bucket: R2Bucket | undefined): Promise<string | null> {
	if (!bucket) return null;
	try {
		const object = await bucket.get(KEY);
		return object ? cleanTelescope(await object.text()) : null;
	} catch (cause) {
		console.error('Home text read error:', cause);
		return null;
	}
}

export async function writeHomeText(bucket: R2Bucket, text: string): Promise<void> {
	await bucket.put(KEY, text, { httpMetadata: { contentType: 'text/markdown; charset=utf-8' } });
}
