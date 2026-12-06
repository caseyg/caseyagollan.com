import type { RequestHandler } from './$types';
import { identities } from '$lib/people-stats';
import { getAllPosts } from '$lib/posts';
import { statsData } from '$lib/server/post-stats';

export const prerender = true;

/** Every account and site the public posts answer, for the page that groups them into people. */
export const GET: RequestHandler = async () => Response.json(identities(statsData(await getAllPosts())));
