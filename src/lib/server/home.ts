import { building } from '$app/environment';
import { DEFAULT_HOME_TEXT } from '$lib/home-text';
import { cleanTelescope } from '$lib/telescope';
import { getAllPosts, getPostPermalink } from '$lib/posts';
import { postAiStatement } from '$lib/post-ai';

import { loadHomeAbout } from '$lib/server/home-about';

const OWN_TYPES = new Set(['note', 'article', 'photo', 'video']);

const SAVED = 'https://caseyagollan.com/api/home/text';

// The copy each save commits to the content repository, when the submodule has one yet.
const committed = Object.values(import.meta.glob<string>('/content/pages/home/text.md', { query: '?raw', import: 'default', eager: true }))[0];
const FALLBACK = cleanTelescope(committed) ?? DEFAULT_HOME_TEXT;

/**
 * The prerendered homepage's own words and newest posts. The telescopic text: A build asks the live site for the text Casey
 * last saved, so the page is built with it and nothing changes under a reader; when the site
 * can't be asked, the copy committed to the content repository stands in (or, before there is
 * one, this repository's), and the page catches up in the browser. A layout being tried out may
 * ask for more notes and articles.
 */
export async function loadHome(fetch: typeof globalThis.fetch, counts = { notes: 3, articles: 4 }) {
	return { ...(await loadHomeAbout(fetch, building)), ...(await homeText(fetch)), ...(await latest(counts)) };
}

/** Casey's own newest writing for the front of the page: notes and articles, nothing liked, reposted or saved. */
async function latest(counts: { notes: number; articles: number }) {
	const own = (await getAllPosts())
		.filter((post) => (post.type === 'note' || post.type === 'article') && !post.draft && !post.deleted && post.visibility !== 'private')
		.sort((a, b) => b.date.localeCompare(a.date));
	return {
		// The graph links this site's post pages only when the post is Casey's own.
		ownPosts: (await getAllPosts()).filter((post) => OWN_TYPES.has(post.type) && !post.draft && !post.deleted && post.visibility !== 'private').map(getPostPermalink),
		noteCards: own.filter((post) => post.type === 'note').slice(0, counts.notes),
		// A card shows a summary or the first words, so the rest of an article needn't travel with the page.
		// Its AI label is read from the whole article first, since marks past the cut would be missed.
		articleCards: own.filter((post) => post.type === 'article').slice(0, counts.articles).map((post) => ({ ...post, aiStatement: postAiStatement(post), content: post.content.slice(0, 600) }))
	};
}

async function homeText(fetch: typeof globalThis.fetch) {
	if (!building) return { homeText: FALLBACK };
	try {
		const response = await fetch(SAVED, { signal: AbortSignal.timeout(5000) });
		const saved = response.ok ? cleanTelescope(((await response.json()) as { text?: unknown }).text) : null;
		return { homeText: saved ?? FALLBACK };
	} catch {
		return { homeText: FALLBACK };
	}
}
