/** The site's posts of Are.na items in the search index: one result each, drawn and filtered as Are.na, at the site's page. */
import type { ArenaDocument } from '../src/lib/arena';
import { getPostPermalink, type Post } from '../src/lib/posts-types';
import { postTags } from '../src/lib/posts-filter';
import { escapeSearchHtml as escape, postSearchContent, postSearchImage, postSearchTitle } from './search-document';

/** The Are.na address of an imported post, which is how the index knows the item; undefined for any other post. */
export function arenaImport(post: Post): string | undefined {
	if (!post.properties?.['pesos-source']?.some((id) => typeof id === 'string' && id.startsWith('arena:'))) return;
	return post.syndication?.find((url) => url.startsWith('https://www.are.na/'));
}

/** `item` is what Are.na says of it now, for its kind and size; blocks by others that Casey connected have none. */
export function arenaPostDocument(post: Post, source: string, item?: ArenaDocument): ArenaDocument & { source: string; tags: string } {
	const title = post.title || item?.title || postSearchTitle(post);
	const featured = post.properties?.featured?.[0];
	const image = typeof featured === 'string' ? { image: featured, image_alt: item?.imageAlt ?? '' } : postSearchImage(post);
	const kind = item?.kind ?? (post.type === 'collection' ? 'channel' : 'block');
	return {
		url: getPostPermalink(post), source, title, kind, date: post.date,
		detail: item?.detail ?? 'Are.na',
		tags: postTags(post).join(', '),
		...(image.image ? { image: image.image, imageAlt: image.image_alt } : {}),
		html: `<h1>${escape(title)}</h1>${postSearchContent(post)}`,
		text: ''
	};
}
