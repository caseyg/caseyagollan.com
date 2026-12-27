import { aiLevel, attributionParts, authorship } from '../authorship';
import { postAiStatement } from '../post-ai';
import type { Post } from '../posts-types';
import type { SlopItem } from '../slop';
import { renderContentSync } from '../utils/renderContent';
import { postIndex } from './post-index';

/** The models a post names: in its statement, then on its `<ai>` marks, each once. */
function postModels(post: Post, statement: string): string[] {
	const stated = (attributionParts(statement)?.model ?? '').split(/,\s*/);
	const marked = /<ai[\s>]/i.test(post.content) ? authorship(renderContentSync(post.content, post.contentFormat)).by : [];
	const models = new Map<string, string>();
	for (const model of [...stated, ...marked]) if (model && !models.has(model.toLowerCase())) models.set(model.toLowerCase(), model);
	return [...models.values()];
}

/** Every post that says how much of it is an AI's, in the posts' order. One that says nothing is left out, never guessed at. */
export function slopIndex(posts: Post[]): SlopItem[] {
	return posts.flatMap((post) => {
		const statement = postAiStatement(post);
		const level = aiLevel(statement);
		return statement && level ? [{ ...postIndex([post])[0], level, models: postModels(post, statement) }] : [];
	});
}
