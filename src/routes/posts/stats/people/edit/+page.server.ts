import type { PageServerLoad } from './$types';
import { EMPTY_PEOPLE } from '$lib/people';
import { readPeople } from '$lib/server/people';
import { COMPOSER_HEADERS } from '$lib/server/publishing/composer-route';
import { editorSession } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

/** The people as grouped, for the signed-in owner to edit; everyone else is asked to sign in. */
export const load: PageServerLoad = async ({ request, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return { signedIn: false as const };
	return { signedIn: true as const, csrf: session.csrf, people: (await readPeople(env?.PUBLISHING_STATE)) ?? EMPTY_PEOPLE };
};
