import { error } from '@sveltejs/kit';
import { getAllPosts, getPostPermalink, postsOnDay } from '$lib/posts';
import type { Post } from '$lib/posts-types';
import { isPublicPost } from '$lib/server/parse-post';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

/** The post types that read as social posts. */
const SOURCE_POST_TYPES: ReadonlySet<string> = new Set(['note', 'reply', 'like', 'repost']);

const isSource = (post: Post) => isPublicPost(post) && SOURCE_POST_TYPES.has(post.type);

/** Notes, replies, likes and reposts, each as JSON beside its page, for sandtable.place and anything else that draws a post as it reads on its source. */
export const entries: EntryGenerator = async () =>
	(await getAllPosts()).filter(isSource).map((post) => {
		const [, year, month, day, slug] = getPostPermalink(post).split('/');
		return { year, month, day, slug };
	});

/** One post, as the feed's chunks give it. */
export const GET: RequestHandler = async ({ params }) => {
	const path = `/${params.year}/${params.month}/${params.day}/${params.slug}/`;
	const post = postsOnDay(await getAllPosts(), `${params.year}-${params.month}-${params.day}`).find((candidate) => isSource(candidate) && getPostPermalink(candidate) === path);
	if (!post) error(404, 'Not found');
	return Response.json(post);
};
