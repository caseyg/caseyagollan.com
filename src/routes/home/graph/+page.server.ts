import type { PageServerLoad } from './$types';
import { readCuration } from '$lib/server/graph-curation';
import { readFound, readGraph } from '$lib/server/home-graph';
import { COMPOSER_HEADERS } from '$lib/server/publishing/composer-route';
import { editorSession } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

/** The saved homepage graph for the signed-in owner to edit; everyone else is asked to sign in. */
export const load: PageServerLoad = async ({ request, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return { signedIn: false as const };
	const [saved, curation, found] = await Promise.all([readGraph(env?.PUBLISHING_STATE), readCuration(env?.PUBLISHING_STATE), readFound(env?.INSIGHT_CACHE)]);
	return { signedIn: true as const, csrf: session.csrf, saved, curation, found };
};
