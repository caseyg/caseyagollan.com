import { getAllPosts } from '$lib/posts';
import type { Facets } from '$lib/posts-filter';
import { PASSAGE_KINDS, type PassageKind } from '$lib/passages';
import { gatherPassages } from '$lib/server/passages';
import type { EntryGenerator, PageServerLoad } from './$types';

/** Posts drawn into the prerendered page; the rest come from the lens's JSON in the browser. */
const FIRST = 60;

export const entries: EntryGenerator = () => PASSAGE_KINDS.map((lens) => ({ lens }));

export const load: PageServerLoad = async ({ params }) => {
	const lens = params.lens as PassageKind;
	const groups = gatherPassages(await getAllPosts())[lens];
	return { lens, first: groups.slice(0, FIRST), more: groups.length > FIRST, postsMenuSelection: {} as Partial<Facets> };
};
