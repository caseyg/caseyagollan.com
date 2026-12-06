import { cleanPeopleMap, publicPeople, type PeopleMap } from '$lib/people';
import { createGitHubStore, GitHubStoreError } from './publishing/github';

/* Public but for `dismissed`: the stats pages show the groups to everyone. */
const KEY = 'people/people.json';

/** The people Casey grouped, or null where none are saved or the bucket is missing. */
export async function readPeople(bucket: R2Bucket | undefined): Promise<PeopleMap | null> {
	if (!bucket) return null;
	try {
		const object = await bucket.get(KEY);
		return object ? cleanPeopleMap(await object.json()) : null;
	} catch (cause) {
		console.error('People read error:', cause);
		return null;
	}
}

export async function writePeople(bucket: R2Bucket, map: PeopleMap): Promise<void> {
	await bucket.put(KEY, JSON.stringify(map), { httpMetadata: { contentType: 'application/json' } });
}

/** Where the groups are kept in the content repository: three folders deep, so no post reader takes it for a post. */
export const PEOPLE_PATH = 'pages/people/people.json';

const fileText = (map: PeopleMap) => `${JSON.stringify(publicPeople(map), null, '\t')}\n`;

/**
 * Commits the groups to the content repository, for their history and for the next build. Only
 * the groups go: what the owner turned down stays in the bucket. A commit that lost a race is
 * tried once more against the newer file.
 */
export async function commitPeople(config: Parameters<typeof createGitHubStore>[0], map: PeopleMap, fetcher?: Parameters<typeof createGitHubStore>[1]): Promise<'committed' | 'unchanged'> {
	const store = createGitHubStore(config, fetcher);
	const text = fileText(map);
	for (let attempt = 0; ; attempt++) {
		const file = await store.read(PEOPLE_PATH);
		if (file?.content === text) return 'unchanged';
		try {
			await store.write(PEOPLE_PATH, text, { sha: file?.sha, message: 'Update the people' });
			return 'committed';
		} catch (cause) {
			if (!(cause instanceof GitHubStoreError) || cause.outcome !== 'conflict' || attempt) throw cause;
		}
	}
}
