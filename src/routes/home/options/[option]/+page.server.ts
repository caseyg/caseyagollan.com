import { error } from '@sveltejs/kit';
import { building } from '$app/environment';
import { getAllPosts, getPostPermalink, type Post } from '$lib/posts';
import { articleLead } from '$lib/post-lead';
import { DEFAULT_HOME_TEXT } from '$lib/home-text';
import { cleanTelescope } from '$lib/telescope';
import { HOME_OPTIONS, type HomeOption, type LatestLine } from '$lib/home-options';
import { loadHomeAbout } from '$lib/server/home-about';
import type { EntryGenerator, PageServerLoad } from './$types';

export const entries: EntryGenerator = () => HOME_OPTIONS.map(({ value }) => ({ option: value }));

const SAVED = 'https://caseyagollan.com/api/home/text';

function plain(content: string, max: number): string {
	const text = content
		.replace(/<[^>]*>/g, '')
		.replace(/^#{1,6}\s+/gm, '')
		.replace(/^\s*[-*+]\s+/gm, '')
		.replace(/!\[[^\]]*\]\([^)]+\)/g, '')
		.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
		.replace(/(\*\*|__)(.*?)\1/g, '$2')
		.replace(/(\*|_)(.*?)\1/g, '$2')
		.replace(/`([^`]+)`/g, '$1')
		.replace(/\s+/g, ' ')
		.trim();
	return text.length <= max ? text : `${text.slice(0, max).replace(/\s+\S*$/, '')}…`;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function line(post: Post): LatestLine {
	const [, year, month, day] = post.date.match(/^(\d{4})-(\d{2})-(\d{2})/) ?? [];
	const lead = articleLead(post)[0] ?? post.photo?.[0];
	return {
		href: getPostPermalink(post),
		type: post.type as 'note' | 'article',
		title: post.title,
		text: plain(post.content, post.type === 'article' ? 220 : 180),
		date: post.date,
		day: year ? `${MONTHS[Number(month) - 1]} ${Number(day)}${year === String(new Date().getFullYear()) ? '' : `, ${year}`}` : '',
		picture: lead ? { url: lead.url, alt: lead.alt } : undefined
	};
}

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
		feed: own.slice(0, 6),
		noteCards: own.filter((post) => post.type === 'note').slice(0, 4),
		// A card shows a summary or the first words, so the rest of an article needn't travel with the page.
		articleCards: own.filter((post) => post.type === 'article').slice(0, 4).map((post) => ({ ...post, content: post.content.slice(0, 600) })),
		latest: own.slice(0, 8).map(line),
		// The newest article that isn't a changelog, for a layout that shows one large.
		lead: own.filter((post) => post.type === 'article' && !/changelog$/i.test(post.title ?? '')).slice(0, 1).map(line),
		articles: own.filter((post) => post.type === 'article').slice(0, 7).map(line),
		notes: own.filter((post) => post.type === 'note').slice(0, 7).map(line)
	};
};
