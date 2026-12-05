import type { MediaItem, Post } from './posts-types';
import { parseImage } from './markdown-figure';

export interface PostLead {
	/** Pictures shown above the title. */
	photos: MediaItem[];
	/** The post's text without a picture that moved above the title. */
	content: string;
}

/**
 * An article's attached pictures, which its page shows above the title.
 * They are its `photo` property, or else a picture standing alone as the first or last thing in
 * Markdown text (where the composer leaves an attached picture). A picture among the paragraphs
 * was placed there and stays; one taken from the text is left out of `content`, so it shows once.
 */
export function articleLead(post: Pick<Post, 'type' | 'content' | 'contentFormat' | 'photo'>): PostLead {
	const content = post.content ?? '';
	if (post.type !== 'article') return { photos: [], content };
	if (post.photo?.length) return { photos: post.photo, content };
	if (post.contentFormat === 'html') return { photos: [], content };

	const blocks = content.trim().split(/\n{2,}/);
	if (blocks.length < 2) return { photos: [], content };
	for (const at of [blocks.length - 1, 0]) {
		const image = parseImage(blocks[at]);
		if (!image) continue;
		const rest = blocks.filter((_, index) => index !== at).join('\n\n');
		return { photos: [{ url: image.src, alt: image.alt || undefined }], content: rest };
	}
	return { photos: [], content };
}
