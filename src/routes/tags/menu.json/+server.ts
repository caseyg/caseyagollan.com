import { getAllPosts } from '$lib/posts';
import { tagsMenu } from '$lib/server/tags-menu';

export const prerender = true;

/** Every tag with its count, for the menu on each tag's page (`posts/tags-menu.svelte.ts`). */
export async function GET() {
	return Response.json(tagsMenu(await getAllPosts()));
}
