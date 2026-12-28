import { error, redirect } from '@sveltejs/kit';
import { galleryView, withView, type GalleryItem } from '$lib/media-gallery';
import type { Post } from '$lib/posts';
import { facetLabels, facetMenu, facetsHref, matchesFacets, parseFacets, wallOf } from '$lib/posts-filter';
import { feedSource, readEntries } from '$lib/server/feed-source';
import { indexFacetEntries, type FeedIndex } from '$lib/server/posts-feed';
import { pageSize } from '$lib/server/list-pages';
import { postWall, wallShown } from '$lib/server/post-wall';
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
	const type = wallOf(facets);
	const view = type === 'video' ? galleryView(url.searchParams) : 'thumbnails';
	const canonical = withView(facetsHref(facets, /^[1-9]\d*$/.test(pageParam) ? Number(pageParam) : 1), view);
	const target = new URL(canonical, url);
	if (target.pathname !== url.pathname || target.searchParams.toString() !== url.searchParams.toString()) {
		redirect(307, canonical);
	}

	const entries = indexFacetEntries(index);
	const matches: number[] = [];
	entries.forEach((entry, i) => {
		if (matchesFacets(entry, facets)) matches.push(i);
	});
	const size = pageSize(facets);
	const totalPages = Math.max(1, Math.ceil(matches.length / size));
	const page = pageNumber(pageParam, totalPages);
	const onPage = matches.slice((page - 1) * size, page * size);

	let posts: Post[] = [];
	// Photos or videos alone show as the same wall as /type/photos and /type/videos.
	let tiles: GalleryItem[] = [];
	try {
		if (type) tiles = await wallShown(platform, url.origin, type, facets);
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
		wall: type && { type, view, ...postWall(tiles, page) },
		totalPosts: type ? tiles.length : matches.length,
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
