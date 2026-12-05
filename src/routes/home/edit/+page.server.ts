import type { PageServerLoad } from './$types';
import { DEFAULT_HOME_TEXT } from '$lib/home-text';
import { readHomeText } from '$lib/server/home-text';
import { COMPOSER_HEADERS } from '$lib/server/publishing/composer-route';
import { publishingConfig } from '$lib/server/publishing/config';
import { editorSession } from '$lib/server/publishing/syndication-editor';

export const prerender = false;

/** The homepage text for the signed-in owner to edit; everyone else is asked to sign in. */
export const load: PageServerLoad = async ({ request, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	const env = platform?.env;
	const session = await editorSession(request, env ?? {}).catch(() => null);
	if (!session) return { signedIn: false as const };
	return {
		signedIn: true as const,
		csrf: session.csrf,
		text: (await readHomeText(env?.PUBLISHING_STATE)) ?? DEFAULT_HOME_TEXT,
		/** Previews keep publishing, and with it uploads, off. */
		uploads: !!publishingConfig(env)?.mediaEnabled
	};
};
