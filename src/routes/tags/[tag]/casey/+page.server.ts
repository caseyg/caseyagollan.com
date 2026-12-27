import { mixedTags, tagPage } from '$lib/server/tag-page';
import type { EntryGenerator, PageServerLoad } from './$types';

/** A tag's page over only what Casey wrote, for the tags that hold other people's posts too. Its older posts are pages of the filtered feed. */
export const prerender = true;

export const entries: EntryGenerator = async () => (await mixedTags()).map((tag) => ({ tag }));

export const load: PageServerLoad = (event) => tagPage(event, true);
