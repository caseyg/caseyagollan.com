import { aiLevel, attributionParts, authorship } from '../authorship';
import { postAbout, postAiStatement } from '../post-ai';
import type { Post } from '../posts-types';
import { AI_CUTOFF, type SlopItem } from '../slop';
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

/** Every post that says how much of it is an AI's, or that it is about AI, in the posts' order. One that says neither is left out, never guessed at. */
export function slopIndex(posts: Post[]): SlopItem[] {
	return posts.flatMap((post) => {
		const statement = postAiStatement(post);
		const level = aiLevel(statement);
		const about = postAbout(post);
		if (!level && !about.length) return [];
		const line = postIndex([post])[0];
		return [{
			...line,
			...(about.length ? { note: about.join(', ') } : {}),
			level: level ?? (line.date < AI_CUTOFF ? 'pre' : undefined),
			models: statement && level ? postModels(post, statement) : [],
			about
		}];
	});
}
