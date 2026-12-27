import type { PageServerLoad } from './$types';
import { redirect } from '@sveltejs/kit';
import { getPostPermalink } from '$lib/posts-types';
import { TAG_TREE } from '$lib/data/tag-tree';
import { tagKey, tagSpeller } from '$lib/tag-tree';

/** The post in the context of one series. An address for a series it isn't in, or no longer is, goes to the post's own. */
export const load: PageServerLoad = async ({ params, parent }) => {
	const { post, series } = await parent();
	const key = tagKey(tagSpeller(TAG_TREE)(params.series));
	const found = series.find((one) => tagKey(one.tag) === key);
	if (!found) redirect(302, encodeURI(getPostPermalink(post)));
	// A renamed series, or its name in capitals, has one address.
	if (params.series !== key) redirect(301, found.here);
	return { context: key };
};
