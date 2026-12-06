import { cleanTelescope, type TelescopePicture } from '$lib/telescope';
import { createGitHubStore, GitHubStoreError } from './publishing/github';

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

/* The pictures added through the editor: the only files its delete may remove from the media bucket. */
const PICTURES = 'home/pictures.json';
const MEDIA_KEY = /(?:^|\/)(\d{4}\/(?:0[1-9]|1[0-2])\/[a-f0-9-]{36}\.(?:jpg|png|gif|webp|avif))$/;

/** Where in the media bucket a picture's address points, or null for an address that isn't one of its pictures. */
export function mediaObject(url: string): string | null {
	try {
		const key = MEDIA_KEY.exec(new URL(url).pathname)?.[1];
		return key ? `publishing/${key}` : null;
	} catch {
		return null;
	}
}

const isPicture = (value: unknown): value is TelescopePicture =>
	!!value && typeof value === 'object' && ['url', 'name', 'added'].every((key) => typeof (value as Record<string, unknown>)[key] === 'string');

export async function readHomePictures(bucket: R2Bucket | undefined): Promise<TelescopePicture[]> {
	if (!bucket) return [];
	try {
		const object = await bucket.get(PICTURES);
		const list = object ? await object.json() : [];
		return Array.isArray(list) ? list.filter(isPicture) : [];
	} catch (cause) {
		console.error('Home pictures read error:', cause);
		return [];
	}
}

const writeHomePictures = (bucket: R2Bucket, pictures: TelescopePicture[]) =>
	bucket.put(PICTURES, JSON.stringify(pictures), { httpMetadata: { contentType: 'application/json' } });

/** Notes a picture just kept, and answers the list. */
export async function addHomePicture(bucket: R2Bucket, picture: TelescopePicture): Promise<TelescopePicture[]> {
	const pictures = [...(await readHomePictures(bucket)).filter((kept) => kept.url !== picture.url), picture];
	await writeHomePictures(bucket, pictures);
	return pictures;
}

/**
 * Deletes a picture from the media bucket and the list, and answers the list. Only a picture the
 * list holds can go: null for any other address, so nothing else in the bucket is ever in reach.
 */
export async function deleteHomePicture(state: R2Bucket, media: R2Bucket, url: string): Promise<TelescopePicture[] | null> {
	const pictures = await readHomePictures(state);
	const object = mediaObject(url);
	if (!object || !pictures.some((picture) => picture.url === url)) return null;
	await media.delete(object);
	const left = pictures.filter((picture) => picture.url !== url);
	await writeHomePictures(state, left);
	return left;
}

/** Where the text is kept in the content repository. */
export const HOME_TEXT_PATH = 'pages/home/text.md';

/**
 * Commits the saved text to the content repository, so it has a history and the next build has
 * it. Nothing is committed when the repository already holds these words. A commit that lost a
 * race is tried once more against the newer file.
 */
export async function commitHomeText(config: Parameters<typeof createGitHubStore>[0], text: string, fetcher?: Parameters<typeof createGitHubStore>[1]): Promise<'committed' | 'unchanged'> {
	const store = createGitHubStore(config, fetcher);
	for (let attempt = 0; ; attempt++) {
		const file = await store.read(HOME_TEXT_PATH);
		if (file?.content === text) return 'unchanged';
		try {
			await store.write(HOME_TEXT_PATH, text, { sha: file?.sha, message: 'Update the homepage text' });
			return 'committed';
		} catch (cause) {
			if (!(cause instanceof GitHubStoreError) || cause.outcome !== 'conflict' || attempt) throw cause;
		}
	}
}
