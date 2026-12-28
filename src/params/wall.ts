import { isWallName } from '$lib/media-gallery';

/** The kinds of post that show as a wall of tiles, so `/posts/feed-data/<chunk>.json` stays free. */
export const match = isWallName;
