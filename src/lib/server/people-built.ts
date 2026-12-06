import { building } from '$app/environment';
import { cleanPeopleMap, EMPTY_PEOPLE, publicPeople, type PeopleMap } from '$lib/people';

const SAVED = 'https://caseyagollan.com/api/people';

// The copy each save commits to the content repository, when the submodule has one yet.
const committed = Object.values(import.meta.glob<string>('/content/pages/people/people.json', { query: '?raw', import: 'default', eager: true }))[0];

function fallback(): PeopleMap {
	try {
		return committed ? publicPeople(cleanPeopleMap(JSON.parse(committed))) : EMPTY_PEOPLE;
	} catch {
		return EMPTY_PEOPLE;
	}
}

/**
 * The groups for a prerendered stats page. A build asks the live site for what Casey last saved;
 * when it can't be asked, the copy committed to the content repository stands in, and the page
 * catches up in the browser.
 */
export async function builtPeople(fetcher: typeof fetch): Promise<PeopleMap> {
	if (!building) return fallback();
	try {
		const response = await fetcher(SAVED, { signal: AbortSignal.timeout(5000) });
		return response.ok ? publicPeople(cleanPeopleMap(await response.json())) : fallback();
	} catch {
		return fallback();
	}
}
