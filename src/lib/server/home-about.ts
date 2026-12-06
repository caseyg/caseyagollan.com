import { cleanAbout, DEFAULT_HOME_ABOUT, HOME_ABOUT_PATH, type HomeAbout, type HomeAboutHtml } from '$lib/home-about';
import { aboutFile } from '$lib/home-about-file';
import { renderContent } from '$lib/utils/renderContent';
import { createGitHubStore, GitHubStoreError } from './publishing/github';

/* Public: the homepage shows all of it to everyone. */
const KEY = 'home/about.json';

/** The sections and h-card Casey saved, or null where none are saved or the bucket is missing. */
export async function readHomeAbout(bucket: R2Bucket | undefined): Promise<HomeAbout | null> {
	if (!bucket) return null;
	try {
		const object = await bucket.get(KEY);
		return object ? cleanAbout(await object.json()) : null;
	} catch (cause) {
		console.error('Home about read error:', cause);
		return null;
	}
}

export async function writeHomeAbout(bucket: R2Bucket, about: HomeAbout): Promise<void> {
	await bucket.put(KEY, JSON.stringify(about), { httpMetadata: { contentType: 'application/json' } });
}

export const aboutHtml = (about: HomeAbout): HomeAboutHtml => ({ currently: renderContent(about.currently), exploring: renderContent(about.exploring) });

/**
 * Commits the saved copy to the content repository as one Markdown file, so it has a history and
 * the next build gives the whole site the new bio and links. Nothing is committed when the
 * repository already says the same. A commit that lost a race is tried once more against the newer file.
 */
export async function commitHomeAbout(config: Parameters<typeof createGitHubStore>[0], about: HomeAbout, message: string, fetcher?: Parameters<typeof createGitHubStore>[1]): Promise<'committed' | 'unchanged'> {
	const store = createGitHubStore(config, fetcher);
	const text = aboutFile(about);
	for (let attempt = 0; ; attempt++) {
		const file = await store.read(HOME_ABOUT_PATH);
		if (file?.content === text) return 'unchanged';
		try {
			await store.write(HOME_ABOUT_PATH, text, { sha: file?.sha, message });
			return 'committed';
		} catch (cause) {
			if (!(cause instanceof GitHubStoreError) || cause.outcome !== 'conflict' || attempt) throw cause;
		}
	}
}

const NAMES: Record<keyof HomeAbout, string> = { intro: 'About Casey', currently: 'Currently', exploring: 'Exploring', bio: 'bio', links: 'links' };

/** A commit message naming what a save changed: "Update the homepage's Currently and bio". */
export function commitMessage(before: HomeAbout, after: HomeAbout): string {
	const changed = (Object.keys(NAMES) as (keyof HomeAbout)[]).filter((key) => JSON.stringify(before[key]) !== JSON.stringify(after[key])).map((key) => NAMES[key]);
	const list = changed.length > 1 ? `${changed.slice(0, -1).join(', ')} and ${changed.at(-1)}` : changed[0];
	return list ? `Update the homepage's ${list}` : 'Update the homepage';
}

const SAVED = 'https://caseyagollan.com/api/home/about';

/**
 * The sections and h-card for the prerendered homepage, with the sections as HTML. A build asks
 * the live site for what Casey last saved, so the page is built with it; when the site can't be
 * asked, the copy in the content repository (or this one) stands in and the page catches up in
 * the browser.
 */
export async function loadHomeAbout(fetcher: typeof fetch, building: boolean): Promise<{ about: HomeAbout; aboutHtml: HomeAboutHtml }> {
	let about = DEFAULT_HOME_ABOUT;
	if (building) {
		try {
			const response = await fetcher(SAVED, { signal: AbortSignal.timeout(5000) });
			about = (response.ok ? cleanAbout(((await response.json()) as { about?: unknown }).about) : null) ?? about;
		} catch { /* The default stands. */ }
	}
	return { about, aboutHtml: aboutHtml(about) };
}

