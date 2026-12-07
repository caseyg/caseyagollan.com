import { describe, expect, test } from 'bun:test';
import { parseGraph } from '../src/lib/graph-markdown';
import { branchFor, fileByBranch, topicBranches } from '../src/lib/home-topics';

const doc = parseGraph(['- Work', '  - IBM', '- Technology', '  - AI', '    - AI Agents', '  - Indieweb', '- Art', '  - Publishing', '---', '- Art -> AI'].join('\n'));

describe('home topics', () => {
	test('branches are the first ring with everything nested under them', () => {
		const branches = topicBranches(doc);
		expect(branches.map((b) => b.topic)).toEqual(['Work', 'Technology', 'Art']);
		expect(branches[1].terms).toEqual(['Technology', 'AI', 'AI Agents', 'Indieweb']);
		// A cross connection doesn't pull AI under Art.
		expect(branches[2].terms).toEqual(['Art', 'Publishing']);
	});

	test('a text goes to the branch whose words it uses most, whole words only', () => {
		const branches = topicBranches(doc);
		expect(branchFor('Stealing fonts from AI labs, more AI', branches)).toBe('Technology');
		expect(branchFor('Publishing at IBM, publishing again', branches)).toBe('Art');
		expect(branchFor('said nothing', branches)).toBeNull();
		expect(branchFor('maintain', branches)).toBeNull();
	});

	test('filing keeps the order and puts the unclaimed aside', () => {
		const { groups, rest } = fileByBranch(['indieweb notes', 'cinnamon', 'IBM'], topicBranches(doc), (s) => s);
		expect(groups.map((g) => g.items)).toEqual([['IBM'], ['indieweb notes'], []]);
		expect(rest).toEqual(['cinnamon']);
	});
});
