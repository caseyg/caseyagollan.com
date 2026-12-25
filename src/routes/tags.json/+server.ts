import { getAllPosts } from '$lib/posts';
import { getTagCounts } from '$lib/server/posts-menu';
import { TAG_TREE } from '$lib/data/tag-tree';
import { tagKey } from '$lib/tag-tree';

export const prerender = true;

/** Every tag the site's posts use, most used first, then organized tags no post carries yet: what the composers' tag fields suggest. */
export async function GET() {
	const used = getTagCounts(await getAllPosts()).map((tag) => tag.name);
	const have = new Set(used.map((tag) => tag.toLowerCase()));
	return Response.json([...used, ...TAG_TREE.tags.map((tag) => tag.name).filter((name) => !have.has(tagKey(name)))]);
}
