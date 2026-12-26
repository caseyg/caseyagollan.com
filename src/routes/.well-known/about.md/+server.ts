import type { RequestHandler } from './$types';
import { DEFAULT_HOME_ABOUT } from '$lib/home-about';
import { readHomeAbout } from '$lib/server/home-about';
import { aboutMarkdown, SOCIALSPEC_FILES, socialspecHeaders } from '$lib/socialspec';

export const prerender = false;

/** AboutSpec: the homepage's own words as Markdown, as Casey last saved them. */
export const GET: RequestHandler = async ({ platform }) => {
	const about = (await readHomeAbout(platform?.env?.PUBLISHING_STATE)) ?? DEFAULT_HOME_ABOUT;
	return new Response(aboutMarkdown(about), { headers: socialspecHeaders(SOCIALSPEC_FILES.about.type) });
};
