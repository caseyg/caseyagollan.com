import { describe, expect, test } from 'bun:test';
import { retagMarkdown } from '../src/lib/server/tag-retag';
import type { TagTree } from '../src/lib/tag-tree';

const tree: TagTree = { tags: [{ name: 'IndieWeb', depth: 0, description: '' }], hidden: [], renamed: { indiewebcamp: 'IndieWeb', iwc: 'indiewebcamp' } };

describe('retagMarkdown', () => {
	test('a list: merged tags become one, the rest kept as written', () => {
		const md = '---\ntitle: Hi # kept\ncategory:\n  - iwc\n  - Micropub\n  - indieweb\ndate: 2026-01-01T10:00:00-05:00\n---\n\nBody #iwc\n';
		expect(retagMarkdown(md, tree)).toBe('---\ntitle: Hi # kept\ncategory:\n  - IndieWeb\n  - Micropub\ndate: 2026-01-01T10:00:00-05:00\n---\n\nBody #iwc\n');
	});
	test('a single tag stays a single line', () => {
		expect(retagMarkdown('---\ncategory: IndieWebCamp\n---\nx', tree)).toBe('---\ncategory: IndieWeb\n---\nx');
	});
	test('nothing renamed: null', () => {
		expect(retagMarkdown('---\ncategory:\n  - Micropub\n---\n', tree)).toBeNull();
		expect(retagMarkdown('no front matter', tree)).toBeNull();
	});
});

describe('commitTagTree', () => {
	test('a merge renames the tag in the posts carrying it, in one commit with the tag file', async () => {
		const { commitTagTree } = await import('../src/lib/server/tag-tree');
		const repo: Record<string, string> = {
			'pages/tags/tags.md': '# IndieWeb\n\n# iwc\n',
			'notes/2026-01-01-a.md': '---\ncategory:\n  - iwc\n---\nA',
			'notes/2026-01-02-b.md': '---\ncategory: Micropub\n---\nB'
		};
		let committed: { path: string; contents: string }[] = [];
		const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			if (url.endsWith('/graphql')) {
				const body = JSON.parse(String(init?.body));
				if (body.query.startsWith('mutation')) {
					committed = body.variables.input.fileChanges.additions.map((file: { path: string; contents: string }) => ({ path: file.path, contents: Buffer.from(file.contents, 'base64').toString() }));
					return Response.json({ data: { createCommitOnBranch: { commit: { oid: 'c1' } } } });
				}
				const repository: Record<string, unknown> = {};
				for (const [name, expression] of Object.entries(body.variables)) if (name.startsWith('e')) repository[`f${name.slice(1)}`] = { oid: 'x', text: repo[String(expression).split(':')[1]], isBinary: false, isTruncated: false };
				return Response.json({ data: { repository } });
			}
			if (url.includes('/git/ref/')) return Response.json({ object: { sha: 'h0' } });
			const path = decodeURIComponent(url.split('/contents/')[1].split('?')[0]);
			return Response.json({ type: 'file', path, sha: 's', encoding: 'base64', content: Buffer.from(repo[path]).toString('base64') });
		}) as typeof fetch;
		const tree = { tags: [{ name: 'IndieWeb', depth: 0, description: '' }], hidden: [], renamed: { iwc: 'IndieWeb' } };
		const files = [{ path: 'notes/2026-01-01-a.md', tags: ['iwc'] }, { path: 'notes/2026-01-02-b.md', tags: ['Micropub'] }];
		const result = await commitTagTree({ owner: 'o', repo: 'r', branch: 'main', token: 't' } as never, tree, files, fetcher);
		expect(result).toEqual({ commit: 'c1', posts: 1 });
		expect(committed.map((file) => file.path)).toEqual(['pages/tags/tags.md', 'notes/2026-01-01-a.md']);
		expect(committed[1].contents).toBe('---\ncategory:\n  - IndieWeb\n---\nA');
	});
});

describe('commitTagTree with a tag’s outline', () => {
	test('the outline file goes in the same commit as the tag file, and alone when the tags are as they were', async () => {
		const { commitTagTree } = await import('../src/lib/server/tag-tree');
		const repo: Record<string, string> = { 'pages/tags/tags.md': '# IndieWeb\n' };
		const commits: string[][] = [];
		const fetcher = (async (input: string | URL | Request, init?: RequestInit) => {
			const url = String(input);
			if (url.endsWith('/graphql')) {
				commits.push(JSON.parse(String(init?.body)).variables.input.fileChanges.additions.map((file: { path: string }) => file.path));
				return Response.json({ data: { createCommitOnBranch: { commit: { oid: `c${commits.length}` } } } });
			}
			if (url.includes('/git/ref/')) return Response.json({ object: { sha: 'h0' } });
			const path = decodeURIComponent(url.split('/contents/')[1].split('?')[0]);
			return Response.json({ type: 'file', path, sha: 's', encoding: 'base64', content: Buffer.from(repo[path]).toString('base64') });
		}) as typeof fetch;
		const config = { owner: 'o', repo: 'r', branch: 'main', token: 't' } as never;
		const outline = [{ path: 'pages/tags/outlines.md', content: '# IndieWeb\n\n- [A](/a/)\n' }];
		const described = { tags: [{ name: 'IndieWeb', depth: 0, description: 'Own your words.' }], hidden: [], renamed: {} };
		expect(await commitTagTree(config, described, [], fetcher, outline)).toEqual({ commit: 'c1', posts: 0 });
		const same = { tags: [{ name: 'IndieWeb', depth: 0, description: '' }], hidden: [], renamed: {} };
		expect(await commitTagTree(config, same, [], fetcher, outline)).toEqual({ commit: 'c2', posts: 0 });
		expect(commits).toEqual([['pages/tags/tags.md', 'pages/tags/outlines.md'], ['pages/tags/outlines.md']]);
	});
});
