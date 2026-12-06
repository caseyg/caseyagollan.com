import type { RequestHandler } from './$types';
import { EMPTY_PEOPLE, publicPeople } from '$lib/people';
import { getAllPosts } from '$lib/posts';
import { readPeople } from '$lib/server/people';
import { peopleViewer } from '$lib/server/people-access';
import { statsData } from '$lib/server/post-stats';

export const prerender = false;

const PRIVATE = { 'cache-control': 'no-store' };

/** The stats with whose posts they answer, and the groups: what the stats page adds for the owner alone. */
export const GET: RequestHandler = async ({ request, platform, url }) => {
	if (!(await peopleViewer(request, platform?.env, url)).allowed) return Response.json({ error: 'Sign in to see the people.' }, { status: 401, headers: PRIVATE });
	return Response.json(
		{ stats: statsData(await getAllPosts()), people: publicPeople((await readPeople(platform?.env?.PUBLISHING_STATE)) ?? EMPTY_PEOPLE) },
		{ headers: PRIVATE }
	);
};
