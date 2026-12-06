import type { RequestHandler } from './$types';
import { getAllPosts } from '$lib/posts';
import { linkedSites } from '$lib/server/post-stats';

export const prerender = true;

/** The sites Casey's posts link to, most posts first, for the people editor to offer. Built with the site, so it is as new as the last post. */
export const GET: RequestHandler = async () => Response.json(linkedSites(await getAllPosts()));
