import { cleanPeopleMap, PEOPLE_API, peopleDemoRequested, readDemoPeople, samePeople, type PeopleMap } from './people';

/**
 * The people as grouped, for a prerendered page: it starts from the groups the page was built
 * with and takes the saved ones once the browser has asked, so a change shows without a build.
 * `?owner=demo` off production reads the groups the demo editor kept in this browser.
 */
export class LivePeople {
	map = $state.raw<PeopleMap>({ people: [] });
	demo = $state(false);

	constructor(built: PeopleMap) {
		this.map = built;
	}

	async load(): Promise<void> {
		if (peopleDemoRequested()) {
			this.demo = true;
			const kept = readDemoPeople();
			if (kept) this.map = kept;
			return;
		}
		try {
			const response = await fetch(PEOPLE_API, { credentials: 'same-origin', cache: 'no-store' });
			if (!response.ok) return;
			const saved = cleanPeopleMap(await response.json());
			if (!samePeople(saved, this.map)) this.map = saved;
		} catch {
			/* The built groups stand. */
		}
	}
}
