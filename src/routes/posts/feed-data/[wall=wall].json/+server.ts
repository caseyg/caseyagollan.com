import { WALLS, type WallName } from '$lib/media-gallery';
import { getFeedEntries } from '$lib/server/posts-feed';
import { wallEntries } from '$lib/server/post-wall';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => (Object.keys(WALLS) as WallName[]).map((wall) => ({ wall }));

/** Every photo or video post as a tile, which walls of them are cut from. */
export const GET: RequestHandler = async ({ params }) => Response.json(wallEntries(await getFeedEntries(), WALLS[params.wall as WallName]));
