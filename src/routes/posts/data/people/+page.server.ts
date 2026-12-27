import type { Facets } from '$lib/posts-filter';
import { EMPTY_PEOPLE, publicPeople } from '$lib/people';
import { getAllPosts } from '$lib/posts';
import { readPeople } from '$lib/server/people';
import { peopleViewer } from '$lib/server/people-access';
import { linkedSites, statsData } from '$lib/server/post-stats';
import { COMPOSER_HEADERS } from '$lib/server/publishing/composer-route';
import type { PageServerLoad } from './$types';

export const prerender = false;

/**
 * Whose posts the posts answer, for the signed-in owner alone: everyone else is asked to sign in
 * and is sent no figures. `?owner=demo` off production opens it without signing in.
 */
export const load: PageServerLoad = async ({ request, platform, setHeaders, url }) => {
	setHeaders(COMPOSER_HEADERS);
	const postsMenuSelection = {} as Partial<Facets>;
	const { session, allowed } = await peopleViewer(request, platform?.env, url);
	if (!allowed) return { signedIn: false as const, postsMenuSelection };
	const posts = await getAllPosts();
	// The owner gets the groups whole (what they turned down too) and the session's token: names and accounts are changed on the page.
	const saved = (await readPeople(platform?.env?.PUBLISHING_STATE)) ?? EMPTY_PEOPLE;
	return {
		signedIn: true as const,
		postsMenuSelection,
		stats: statsData(posts),
		people: session ? saved : publicPeople(saved),
		csrf: session?.csrf,
		linked: linkedSites(posts),
		built: new Date().toISOString()
	};
};
