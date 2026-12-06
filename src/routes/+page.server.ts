import { building } from '$app/environment';
import type { PageServerLoad } from './$types';
import { DEFAULT_HOME_TEXT } from '$lib/home-text';
import { cleanTelescope } from '$lib/telescope';
import { loadHomeAbout } from '$lib/server/home-about';

const SAVED = 'https://caseyagollan.com/api/home/text';

/**
 * The telescopic text for the prerendered homepage. A build asks the live site for the text Casey
 * last saved, so the page is built with it and nothing changes under a reader; when the site
 * can't be asked, the repository's own copy stands in and the page catches up in the browser.
 */
export const load: PageServerLoad = async ({ fetch }) => ({ ...(await loadHomeAbout(fetch, building)), ...(await homeText(fetch)) });

async function homeText(fetch: typeof globalThis.fetch) {
	if (!building) return { homeText: DEFAULT_HOME_TEXT };
	try {
		const response = await fetch(SAVED, { signal: AbortSignal.timeout(5000) });
		const saved = response.ok ? cleanTelescope(((await response.json()) as { text?: unknown }).text) : null;
		return { homeText: saved ?? DEFAULT_HOME_TEXT };
	} catch {
		return { homeText: DEFAULT_HOME_TEXT };
	}
}
