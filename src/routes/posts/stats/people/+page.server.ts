import type { Facets } from '$lib/posts-filter';
import { EMPTY_PEOPLE, publicPeople } from '$lib/people';
import { getAllPosts } from '$lib/posts';
import { readPeople } from '$lib/server/people';
import { statsData } from '$lib/server/post-stats';
import { COMPOSER_HEADERS } from '$lib/server/publishing/composer-route';
import { editorSession } from '$lib/server/publishing/syndication-editor';
import type { PageServerLoad } from './$types';

export const prerender = false;

/**
 * Whose posts the posts answer, for the signed-in owner alone: everyone else is asked to sign in
 * and is sent no figures. `?owner=demo` off production opens it without signing in.
 */
export const load: PageServerLoad = async ({ request, platform, setHeaders, url }) => {
	setHeaders(COMPOSER_HEADERS);
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	const demo = url.hostname !== 'caseyagollan.com' && url.searchParams.get('owner') === 'demo';
	const postsMenuSelection = {} as Partial<Facets>;
	if (!session && !demo) return { signedIn: false as const, postsMenuSelection };
	return {
		signedIn: true as const,
		postsMenuSelection,
		stats: statsData(await getAllPosts()),
		people: publicPeople((await readPeople(env?.PUBLISHING_STATE).catch(() => null)) ?? EMPTY_PEOPLE),
		built: new Date().toISOString()
	};
};
