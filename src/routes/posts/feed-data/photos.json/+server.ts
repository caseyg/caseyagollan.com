import { getFeedEntries } from '$lib/server/posts-feed';
import { photoEntries } from '$lib/server/photo-wall';

export const prerender = true;

/** Every photo post as a tile, which walls of photos are cut from. */
export const GET = async () => Response.json(photoEntries(await getFeedEntries()));
