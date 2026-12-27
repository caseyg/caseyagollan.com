import { getAllTags, oncePerPosts, tagsWithPages } from '../posts';
import { TAG_TREE } from '../data/tag-tree';
import { outlinedTags, tagSeries } from './tag-outline';
import type { TagsMenuEntry } from '../tags-menu';

/** Every tag with its count, the series first in Casey's order, then most used first: what a tag page's last crumb switches between. */
export const tagsMenu = oncePerPosts((posts): TagsMenuEntry[] => {
	const series = tagSeries(posts, new Set([...tagsWithPages(posts), ...outlinedTags()])).filter((one) => one.placing !== 'hidden');
	const order = new Map(series.map((one, index) => [one.key, index - series.length]));
	const hidden = new Set(TAG_TREE.hidden);
	const place = (name: string) => order.get(name.toLowerCase()) ?? 0;
	return [...getAllTags(posts)]
		.sort((a, b) => place(a[0]) - place(b[0]) || b[1] - a[1])
		.map(([name, count]) => ({
			name,
			count,
			...(order.has(name.toLowerCase()) ? { series: true } : {}),
			...(hidden.has(name.toLowerCase()) ? { hidden: true } : {})
		}));
});
