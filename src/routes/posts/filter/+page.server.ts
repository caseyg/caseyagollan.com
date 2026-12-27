import { error, redirect } from '@sveltejs/kit';
import type { GalleryItem } from '$lib/media-gallery';
import type { Post } from '$lib/posts';
import { facetLabels, facetMenu, facetsHref, matchesFacets, parseFacets } from '$lib/posts-filter';
import { feedSource, readEntries } from '$lib/server/feed-source';
import { indexFacetEntries, type FeedIndex } from '$lib/server/posts-feed';
import { pageSize } from '$lib/server/list-pages';
import { isPhotoWall, photosShown, photoWall } from '$lib/server/photo-wall';
import { pageNumber, postsByDayArray } from '$lib/server/posts-page';
import type { PageServerLoad } from './$types';
import { TAG_TREE } from '$lib/data/tag-tree';
import { subtreeTag } from '$lib/tag-tree';

// Any combination of types, tags and years can be requested, so render on demand from prerendered feed data.
export const prerender = false;

export const load: PageServerLoad = async ({ url, platform }) => {
	const source = feedSource(platform, url.origin);

	let index: FeedIndex;
	try {
		index = await source.index();
	} catch (cause) {
		console.error('Could not read feed index', cause);
		error(503, 'Posts temporarily unavailable. Please try again shortly.');
	}

	const facets = parseFacets(url.searchParams);
	const pageParam = url.searchParams.get('page') ?? '1';

	// Each view has one URL: nothing chosen is the static feed, a lone year or tag is its own page.
	const canonical = facetsHref(facets, /^[1-9]\d*$/.test(pageParam) ? Number(pageParam) : 1);
	const target = new URL(canonical, url);
	if (target.pathname !== url.pathname || target.searchParams.toString() !== url.searchParams.toString()) {
		redirect(307, canonical);
	}

	const entries = indexFacetEntries(index);
	const matches: number[] = [];
	entries.forEach((entry, i) => {
		if (matchesFacets(entry, facets)) matches.push(i);
	});
	// Photos alone show as the same gallery as /type/photos.
	const photosOnly = isPhotoWall(facets);
	const size = pageSize(facets);
	const totalPages = Math.max(1, Math.ceil(matches.length / size));
	const page = pageNumber(pageParam, totalPages);
	const onPage = matches.slice((page - 1) * size, page * size);

	let posts: Post[] = [];
	let photos: GalleryItem[] = [];
	try {
		if (photosOnly) photos = await photosShown(platform, url.origin, facets);
		else posts = await readEntries(source, index.chunkSize, onPage);
	} catch (cause) {
		console.error('Could not read feed data', cause);
		error(503, 'Posts temporarily unavailable. Please try again shortly.');
	}

	// A tag chosen with every tag under it is that tag's own list: named for it, with its page as "Everyone".
	const whole = facets.tags.length > 1 ? subtreeTag(TAG_TREE, facets.tags) : undefined;
	const tagHome = whole && !facets.types.length && !facets.years.length ? `/tags/${encodeURIComponent(whole)}/` : undefined;

	return {
		tagHome,
		postsByDay: postsByDayArray(posts),
		photos: photosOnly ? photoWall(photos, page) : undefined,
		totalPosts: photosOnly ? photos.length : matches.length,
		page,
		totalPages,
		// Rendered on request, so its menu is built here rather than in the browser.
		postsMenu: facetMenu(entries, index.tagNames, facets, index.hiddenTags, index.seriesTags),
		postsMenuSelection: facets,
		facets,
		// The tiles stay over the feed while only "by Casey" narrows it.
		browse: index.browse,
		filterLabels: facetLabels(whole ? { ...facets, tags: [whole] } : facets, index.tagNames)
	};
};
