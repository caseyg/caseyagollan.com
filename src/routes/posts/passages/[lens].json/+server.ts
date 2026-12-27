import { error } from '@sveltejs/kit';
import { getAllPosts } from '$lib/posts';
import { isPassageKind, PASSAGE_KINDS } from '$lib/passages';
import { gatherPassages } from '$lib/server/passages';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => PASSAGE_KINDS.map((lens) => ({ lens }));

/** Every passage of a lens (`PassageGroup`s, newest first), which its page loads after the first ones. */
export const GET: RequestHandler = async ({ params }) => {
	if (!isPassageKind(params.lens)) error(404, 'Not found');
	return Response.json(gatherPassages(await getAllPosts())[params.lens]);
};
