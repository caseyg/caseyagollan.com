import type { RequestHandler } from './$types';
import { identities } from '$lib/people-stats';
import { getAllPosts } from '$lib/posts';
import { peopleViewer } from '$lib/server/people-access';
import { syncProfiles } from '$lib/server/people-profiles';
import { statsData } from '$lib/server/post-stats';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/**
 * The sites named in the profiles of the accounts the posts answer, for the people editor to
 * suggest a person's own site: the owner's alone. Each ask reads the next batch of profiles not
 * read yet; `remaining` says how many are left, so the editor asks again until there are none.
 */
export const GET: RequestHandler = async ({ request, platform, url }) => {
	if (!(await peopleViewer(request, platform?.env, url)).allowed) return Response.json({ error: 'Sign in to see the people.' }, { status: 401, headers: PRIVATE });
	const handles = identities(statsData(await getAllPosts())).map(({ id }) => id);
	const { file, remaining } = await syncProfiles(platform?.env ?? {}, handles);
	const profiles = Object.fromEntries(Object.entries(file.profiles).flatMap(([handle, { sites, own }]) => (sites.length ? [[handle, { sites, ...(own ? { own } : {}) }]] : [])));
	return Response.json({ profiles, remaining }, { headers: PRIVATE });
};
