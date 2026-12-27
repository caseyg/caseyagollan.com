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

/** What a post is about, as its `ai-about` says: "AI", "Computer vision", "Algorithmic art". Not how it was made, which is its statement. */
export const postAbout = (post: Pick<Post, 'properties'>): string[] =>
	(post.properties?.['ai-about'] ?? []).filter((subject): subject is string => typeof subject === 'string' && !!subject.trim());
