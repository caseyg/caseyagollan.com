import { getAllPosts } from '$lib/posts';
import { getTagCounts } from '$lib/server/posts-menu';

export const prerender = true;

/** Every tag the site's posts use, most used first: what the composers' tag fields suggest. */
export async function GET() {
	return Response.json(getTagCounts(await getAllPosts()).map((tag) => tag.name));
}
