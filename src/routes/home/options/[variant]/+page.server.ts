import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageServerLoad } from './$types';
import { loadHome } from '$lib/server/home';

/** Homepage layouts being tried out, one address each, until one is picked. */
const VARIANTS = ['atlas', 'web', 'paper', 'board', 'broadsheet', 'scatter', 'margins'] as const;
const NOTES: Record<(typeof VARIANTS)[number], number> = { atlas: 12, web: 6, paper: 5, board: 6, broadsheet: 5, scatter: 6, margins: 6 };
const ARTICLES: Record<(typeof VARIANTS)[number], number> = { atlas: 8, web: 5, paper: 5, board: 5, broadsheet: 5, scatter: 5, margins: 5 };

export const entries: EntryGenerator = () => VARIANTS.map((variant) => ({ variant }));

export const load: PageServerLoad = async ({ fetch, params }) => {
	const variant = VARIANTS.find((name) => name === params.variant);
	if (!variant) error(404, 'Not found');
	return { variant, ...(await loadHome(fetch, { notes: NOTES[variant], articles: ARTICLES[variant] })) };
};
