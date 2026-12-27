import { getAllPosts, tagsWithPages, type Post } from '$lib/posts';
import { TAG_TREE } from '$lib/data/tag-tree';
import { authored } from '$lib/post-stats';
import { BROWSE_TAGS, browseCounts, type PostsBrowse } from '$lib/posts-browse';
import { tagKey } from '$lib/tag-tree';
import { getTagCounts } from './posts-menu';
import { outlinedTags, tagSeries } from './tag-outline';

const built = new WeakMap<Post[], PostsBrowse>();

/** What the tiles on /posts draw. Tags Casey hid from the menus are in none of it, as on /tags. */
export function postsBrowse(posts: Post[]): PostsBrowse {
	let browse = built.get(posts);
	if (!browse) {
		const hidden = new Set(TAG_TREE.hidden);
		const withPages = new Set([...tagsWithPages(posts), ...outlinedTags(), ...TAG_TREE.tags.map((tag) => tagKey(tag.name))]);
		const tags = getTagCounts(posts).filter((tag) => !hidden.has(tag.name.toLowerCase()));
		browse = {
			series: tagSeries(posts, withPages)
				.filter((one) => one.placing !== 'hidden' && !hidden.has(one.key))
				.map((one) => ({ name: one.name, published: one.progress.published, total: one.progress.total })),
			tags: tags.slice(0, BROWSE_TAGS).map(({ name, count }) => ({ name, count })),
			tagCount: tags.length,
			...browseCounts(posts, authored)
		};
		built.set(posts, browse);
	}
	return browse;
}

export async function getPostsBrowse(): Promise<PostsBrowse> {
	return postsBrowse(await getAllPosts());
}
