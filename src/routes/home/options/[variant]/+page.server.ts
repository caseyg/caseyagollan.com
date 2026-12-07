import { error } from '@sveltejs/kit';
import type { EntryGenerator, PageServerLoad } from './$types';
import { loadHome } from '$lib/server/home';

/** Homepage layouts being tried out, one address each, until one is picked. */
const VARIANTS = ['bento', 'paper', 'board'] as const;

export const entries: EntryGenerator = () => VARIANTS.map((variant) => ({ variant }));

export const load: PageServerLoad = async ({ fetch, params }) => {
	const variant = VARIANTS.find((name) => name === params.variant);
	if (!variant) error(404, 'Not found');
	return { variant, ...(await loadHome(fetch, { notes: variant === 'board' ? 6 : variant === 'paper' ? 5 : 3, articles: 4 })) };
};
