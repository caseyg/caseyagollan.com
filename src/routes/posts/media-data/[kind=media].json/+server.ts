import { getAllPosts } from '$lib/posts';
import { MEDIA_KINDS, type MediaKind } from '$lib/media-gallery';
import { mediaGalleries } from '$lib/server/media-gallery';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => MEDIA_KINDS.map((kind) => ({ kind }));

/** Every image, or every video, in the posts, which /posts/images and /posts/videos cut their pages from. */
export const GET: RequestHandler = async ({ params }) =>
	Response.json(mediaGalleries(await getAllPosts())[params.kind as MediaKind]);
