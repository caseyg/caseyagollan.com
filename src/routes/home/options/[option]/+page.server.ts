import { error } from '@sveltejs/kit';
import { building } from '$app/environment';
import { getAllPosts } from '$lib/posts';
import { DEFAULT_HOME_TEXT } from '$lib/home-text';
import { cleanTelescope } from '$lib/telescope';
import { HOME_OPTIONS, type HomeOption } from '$lib/home-options';
import { loadHomeAbout } from '$lib/server/home-about';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => HOME_OPTIONS.map(({ value }) => ({ option: value }));

const SAVED = 'https://caseyagollan.com/api/home/text';

/** Casey's own writing, newest first: notes and articles, nothing liked, reposted or saved. */
export const load: PageServerLoad = async ({ params, fetch }) => {
	if (!HOME_OPTIONS.some(({ value }) => value === params.option)) error(404, 'Not found');
	const own = (await getAllPosts())
		.filter((post) => (post.type === 'note' || post.type === 'article') && !post.draft && !post.deleted && post.visibility !== 'private')
		.sort((a, b) => b.date.localeCompare(a.date));
	let homeText = DEFAULT_HOME_TEXT;
	if (building) {
		try {
			const response = await fetch(SAVED, { signal: AbortSignal.timeout(5000) });
			const saved = response.ok ? cleanTelescope(((await response.json()) as { text?: unknown }).text) : null;
			if (saved) homeText = saved;
		} catch { /* The repository's copy stands in. */ }
	}
	return {
		...(await loadHomeAbout(fetch, building)),
		option: params.option as HomeOption,
		homeText,
		noteCards: own.filter((post) => post.type === 'note').slice(0, 3),
		// A card shows a summary or the first words, so the rest of an article needn't travel with the page.
		articleCards: own.filter((post) => post.type === 'article').slice(0, 4).map((post) => ({ ...post, content: post.content.slice(0, 600) }))
	};
};
