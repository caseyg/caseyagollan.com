import type { RequestHandler } from './$types';
import { DEFAULT_HOME_ABOUT } from '$lib/home-about';
import { SITE_IDENTITY } from '$lib/identity';
import { readHomeAbout } from '$lib/server/home-about';
import { contactVcard, SOCIALSPEC_FILES, socialspecHeaders } from '$lib/socialspec';

export const prerender = false;

/** ContactSpec: the h-card as a vCard, with the bio and links as Casey last saved them. */
export const GET: RequestHandler = async ({ platform }) => {
	const about = (await readHomeAbout(platform?.env?.PUBLISHING_STATE)) ?? DEFAULT_HOME_ABOUT;
	return new Response(contactVcard(SITE_IDENTITY, about), { headers: socialspecHeaders(SOCIALSPEC_FILES.contact.type) });
};
