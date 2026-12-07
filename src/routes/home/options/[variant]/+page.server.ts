import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageServerLoad } from './$types';
import { loadHome } from '$lib/server/home';

/** Homepage layouts being tried out, one address each, until one is picked. */
const VARIANTS = ['paper', 'board', 'broadsheet', 'scatter', 'margins'] as const;
const NOTES: Record<(typeof VARIANTS)[number], number> = { paper: 5, board: 6, broadsheet: 5, scatter: 6, margins: 6 };

export const entries: EntryGenerator = () => VARIANTS.map((variant) => ({ variant }));

export const load: PageServerLoad = async ({ fetch, params }) => {
	const variant = VARIANTS.find((name) => name === params.variant);
	if (!variant) error(404, 'Not found');
	return { variant, ...(await loadHome(fetch, { notes: NOTES[variant], articles: 5 })) };
};
