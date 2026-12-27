import type { PageServerLoad } from './$types';
import { EMPTY_PEOPLE } from '$lib/people';
import { identities } from '$lib/people-stats';
import { getAllPosts } from '$lib/posts';
import { readPeople } from '$lib/server/people';
import { peopleViewer } from '$lib/server/people-access';
import { linkedSites, statsData } from '$lib/server/post-stats';
import { COMPOSER_HEADERS } from '$lib/server/publishing/composer-route';

export const prerender = false;

/**
 * The people as grouped, for the signed-in owner to edit, with every account and site the posts
 * answer and the sites they link to; everyone else is asked to sign in and is sent none of it.
 * `?owner=demo` off production gets the accounts and keeps its groups in the browser.
 */
export const load: PageServerLoad = async ({ request, platform, setHeaders, url }) => {
	setHeaders(COMPOSER_HEADERS);
	const env = platform?.env;
	const { session, allowed } = await peopleViewer(request, env, url);
	if (!allowed) return { signedIn: false as const };
	const posts = await getAllPosts();
	const lists = { identities: identities(statsData(posts)), linked: linkedSites(posts) };
	if (!session) return { signedIn: false as const, ...lists };
	return { signedIn: true as const, csrf: session.csrf, people: (await readPeople(env?.PUBLISHING_STATE)) ?? EMPTY_PEOPLE, ...lists };
};
