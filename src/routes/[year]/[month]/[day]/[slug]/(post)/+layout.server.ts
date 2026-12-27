import type { Facets } from '$lib/posts-filter';
import type { LayoutServerLoad } from './$types';
import { getAllPosts, getPostPermalink, postsOnDay, tagsWithPages } from '$lib/posts';
import { outlinedTags, postSeries } from '$lib/server/tag-outline';
import { building } from '$app/environment';
import { getGitHubPost, validPostParams } from '$lib/server/github-posts';
import { publicationRevision } from '$lib/server/publishing/publication';
import { isPublicPost } from '$lib/server/parse-post';
import { publishingConfig } from '$lib/server/publishing/config';
import { error, redirect } from '@sveltejs/kit';
import { movedPost } from '$lib/server/renamed-posts';

// Keep generated posts static, but retain this route in the Worker for new URLs.
export const prerender = 'auto';
// A post's address ends in a slash, as its canonical link, the feeds, Webmentions and syndicated
// copies all say, so serve it there (a .../slug/index.html file) and redirect the bare form to it.
export const trailingSlash = 'always';

export const load: LayoutServerLoad = async (event) => {
	const { params, fetch, setHeaders } = event;
	const { year, month, day, slug } = params;
	if (!building) setHeaders({ 'cache-control': 'no-store' });
	if (!validPostParams(params)) error(404, 'Not found');

	const dateKey = `${year}-${month}-${day}`;
	const posts = await getAllPosts();
	let post = postsOnDay(posts, dateKey).find(p => p.slug === slug);
	// A post whose slug changed keeps its old address as a permanent redirect.
	const moved = post ? undefined : movedPost(posts, params);
	if (moved) redirect(301, encodeURI(getPostPermalink(moved)) + (event.url.pathname.match(/\/in\/[^/]+\/?$/)?.[0].slice(1) ?? ''));
	if (!post && !building) {
		try {
			const publishing = publishingConfig(event.platform?.env);
			post = (await getGitHubPost(params, fetch, publishing?.token ?? event.platform?.env?.GITHUB_CONTENT_TOKEN, publishing)) ?? undefined;
		} catch (cause) {
			console.error('Could not load post from GitHub', cause);
			error(503, 'Post temporarily unavailable. Please try again shortly.');
		}
	}

	if (!post) error(404, 'Post not found');
	if (!isPublicPost(post)) error(post.deleted ? 410 : 404, post.deleted ? 'Post deleted' : 'Post not found');
	// The series (tag outlines) the post is part of, with the posts before and after it.
	const series = postSeries(getPostPermalink(post), posts, [...tagsWithPages(posts), ...outlinedTags()]);
	return { year, month, day, post, series, postsMenuSelection: {} as Partial<Facets>, revision: await publicationRevision(post) };
};
