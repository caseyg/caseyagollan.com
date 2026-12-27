import { builtTags, tagPage } from '$lib/server/tag-page';
import type { EntryGenerator, PageServerLoad } from './$types';

/** Built ahead: tags with posts, with an outline, or organized. Any other tag's page is drawn when asked, for the owner only. */
export const prerender = 'auto';

export const entries: EntryGenerator = async () => (await builtTags()).map((tag) => ({ tag }));

export const load: PageServerLoad = (event) => tagPage(event);
