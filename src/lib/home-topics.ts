import { CENTER, type GraphDoc } from './graph-markdown';

/*
 * The homepage graph as a way to sort the page: each of Casey's own topics (the graph's first ring)
 * with every topic nested under it, and a post filed under the topic whose words it uses most.
 */

export interface TopicBranch {
	topic: string;
	/** The topic and everything nested under it, as written in the graph. */
	terms: string[];
	/** The topics directly under it. */
	children: string[];
}

/** The graph's first ring, each with the names that hang off it (nested links only, not cross connections). */
export function topicBranches(doc: GraphDoc): TopicBranch[] {
	const children = new Map<string, string[]>();
	for (const link of doc.links) if (!link.cross) (children.get(link.source) ?? children.set(link.source, []).get(link.source)!).push(link.target);
	const below = (topic: string, seen = new Set<string>()): string[] => {
		if (seen.has(topic)) return [];
		seen.add(topic);
		return [topic, ...(children.get(topic) ?? []).flatMap((child) => below(child, seen))];
	};
	return (children.get(CENTER) ?? []).map((topic) => ({ topic, terms: below(topic), children: children.get(topic) ?? [] }));
}

const escape = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** How often a text uses a term, whole words only, ignoring case. */
function uses(text: string, term: string): number {
	const words = term.trim();
	if (words.length < 2) return 0;
	return text.match(new RegExp(`(?<![\\p{L}\\p{N}])${escape(words)}(?![\\p{L}\\p{N}])`, 'giu'))?.length ?? 0;
}

/** The branch a text belongs to: the one whose terms it uses most (the first on a tie), or null when it uses none. */
export function branchFor(text: string, branches: TopicBranch[]): string | null {
	let best: string | null = null;
	let score = 0;
	for (const branch of branches) {
		const count = branch.terms.reduce((sum, term) => sum + uses(text, term), 0);
		if (count > score) [best, score] = [branch.topic, count];
	}
	return best;
}

/** Items filed under their branches, in the branches' order; `rest` holds what no branch claims. */
export function fileByBranch<T>(items: T[], branches: TopicBranch[], text: (item: T) => string): { groups: { branch: TopicBranch; items: T[] }[]; rest: T[] } {
	const groups = branches.map((branch) => ({ branch, items: [] as T[] }));
	const rest: T[] = [];
	for (const item of items) {
		const topic = branchFor(text(item), branches);
		const group = groups.find((entry) => entry.branch.topic === topic);
		if (group) group.items.push(item);
		else rest.push(item);
	}
	return { groups, rest };
}
