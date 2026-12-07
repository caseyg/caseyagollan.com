import { getAllPosts } from '$lib/posts';
import { postIndex } from '$lib/server/post-index';

export const prerender = true;

/** Every post as one line (`IndexItem`), which /posts loads to search and filter all of them. */
export async function GET() {
	return Response.json(postIndex(await getAllPosts()));
}
