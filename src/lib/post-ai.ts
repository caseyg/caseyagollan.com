import { postAttribution } from './authorship';
import { renderContentSync } from './utils/renderContent';
import type { Post } from './posts-types';

/**
 * The statement a post's AI label is read from (`AiLabel`): the one written on it, else the
 * one its `<ai>` marks give. Nothing for a post with neither, which is most of them, so a
 * list of cards renders only the few posts that could have one.
 */
export function postAiStatement(post: Pick<Post, 'content' | 'contentFormat' | 'properties' | 'aiStatement'>): string | undefined {
	if (post.aiStatement) return post.aiStatement;
	const stated = post.properties?.['ai-attribution'];
	if (!stated && !/<ai[\s>]/i.test(post.content ?? '')) return undefined;
	return postAttribution(renderContentSync(post.content ?? '', post.contentFormat), stated)?.short;
}
