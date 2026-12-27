import type { PageServerLoad } from './$types';
import { bundledDraftPaths } from '$lib/server/bundled-drafts';
import { composerDraftItem, contentDraftItem, DEMO_DRAFTS, DEMO_SERIES, type IndexItem } from '$lib/post-index';
import { COMPOSER_HEADERS, composerContext } from '$lib/server/publishing/composer-route';
import { listContentDrafts } from '$lib/server/publishing/content-drafts';
import { draftSeries, readTagOutlines } from '$lib/server/tag-outline';
import { publishingConfig } from '$lib/server/publishing/config';

export const prerender = false;

/**
 * The owner's drafts, wherever each is kept: the private drafts repository (composer, Quill,
 * Otso) and the content repository (marked draft on main, or on an open pull request). The
 * composer's close button comes here. `?owner=demo` off production lists sample drafts. With the
 * drafts hub, the page keeps Casey's own order of drafts and follows changes made on other devices
 * (`/api/drafts/order`, `src/lib/drafts-events.ts`).
 */
export const load: PageServerLoad = async ({ request, url, platform, setHeaders }) => {
	setHeaders(COMPOSER_HEADERS);
	if (url.hostname !== 'caseyagollan.com' && url.searchParams.get('owner') === 'demo') {
		return { signedIn: true as const, demo: true, hub: false, csrf: '', drafts: DEMO_DRAFTS, draftsError: '', content: Promise.resolve([] as IndexItem[]), series: DEMO_SERIES, seriesNow: Promise.resolve(DEMO_SERIES) };
	}
	// Where publishing is off, as on previews, there are no drafts to list: ask to sign in.
	if (!publishingConfig(platform?.env)) return { signedIn: false as const };
	const context = await composerContext(request, platform?.env);
	if (!context) return { signedIn: false as const };
	let drafts: IndexItem[] = [], draftsError = '';
	// The hub out of reach still lists every draft, from its snapshots in the drafts folder.
	try {
		if (context.drafts) {
			const listing = await context.drafts.list();
			drafts = listing.map(composerDraftItem);
			draftsError = listing.unavailable ?? '';
		}
	} catch (cause) { draftsError = cause instanceof Error ? cause.message : 'Drafts could not be loaded.'; }
	// Streamed: the private drafts show while GitHub is read for the content repository's.
	const content = listContentDrafts(context.config, fetch, bundledDraftPaths())
		.then(({ drafts: found }) => found.map(contentDraftItem), () => [] as IndexItem[]);
	// The build's series show at once; what was saved since the build follows.
	const seriesNow = readTagOutlines(context.config).then((outlines) => draftSeries(outlines));
	// Only the drafts hub keeps Casey's own order and says when drafts change.
	const hub = !!context.drafts && 'place' in context.drafts;
	return { signedIn: true as const, demo: false, hub, csrf: context.session.csrf, drafts, draftsError, content, series: draftSeries(), seriesNow };
};
