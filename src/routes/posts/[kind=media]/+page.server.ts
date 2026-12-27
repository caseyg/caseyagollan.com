import { redirect } from '@sveltejs/kit';
import { MEDIA_LABELS, mediaHref, type MediaKind } from '$lib/media-gallery';
import type { Facets } from '$lib/posts-filter';
import { mediaPagePlanned } from '$lib/server/media-page';
import type { PageServerLoad } from './$types';

// Rendered on request from prerendered data, as /posts/filter is: whose and which page are in the query.
export const prerender = false;

export const load: PageServerLoad = async (event) => {
	const { params, url } = event;
	const kind = params.kind as MediaKind;
	const own = url.searchParams.get('by')?.toLowerCase() === 'casey';
	const pageParam = url.searchParams.get('page') ?? '1';

	// Each view has one address.
	const canonical = mediaHref(kind, own, /^[1-9]\d*$/.test(pageParam) ? Number(pageParam) : 1);
	if (new URL(canonical, url).search !== url.search) redirect(307, canonical);

	return {
		postsMenuSelection: {} as Partial<Facets>,
		kind,
		title: MEDIA_LABELS[kind],
		own,
		...(await mediaPagePlanned(event, kind, own, pageParam))
	};
};
