import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { cleanGraph, currentGraph, editGraph, editorGraph, graphHash, graphView, parseGraph, serializeGraph, sourcesToAdd, topicName, withSources } from '../src/lib/graph-markdown';
import { commitGraph, GRAPH_CONTENT_PATH, withoutSaved, writeGraph, readGraph } from '../src/lib/server/home-graph';
import { emptyCuration } from '../src/lib/graph-curation';

const FILE = readFileSync(new URL('../src/lib/data/graph.md', import.meta.url), 'utf8');
const SMALL = `- Work
  - IBM
- Research
  - Knowledge management
`;
const page = (url: string, title = 'A page', cited_text: string | null = null) => ({ url, title, page_age: null, cited_text });

describe('graph file', () => {
	test('the repository copy is written the way the editor writes it', () => {
		expect(serializeGraph(parseGraph(FILE))).toBe(FILE);
	});

	test('nesting gives parents, depth gives kinds, and Casey is the centre', () => {
		const view = graphView(parseGraph(SMALL));
		expect(view.nodes.map((node) => [node.id, node.type, node.parent])).toEqual([
			['Casey', 'center', null], ['Work', 'category', 'Casey'], ['IBM', 'subcategory', 'Work'], ['Research', 'category', 'Casey'], ['Knowledge management', 'subcategory', 'Research']
		]);
		expect(view.links).toContainEqual({ source: 'Casey', target: 'Work' });
	});

	test('a connection to a topic the file lacks is kept as written but not drawn', () => {
		const text = `${SMALL}\n---\n\n## Cross-links\n- IBM -> Nowhere\n- IBM -> Research\n`;
		const doc = parseGraph(text);
		expect(doc.loose).toEqual(['- IBM -> Nowhere']);
		expect(graphView(doc).links).toContainEqual({ source: 'IBM', target: 'Research' });
		expect(serializeGraph(doc)).toContain('- IBM -> Nowhere');
	});

	test('a link is a page under its topic, and survives odd characters', () => {
		const source = page('https://example.com/a_(b)?q=1', 'Brackets [and] "quotes"', 'She said "hi" \\ bye');
		const text = editGraph(SMALL, { edit: 'add-source', topic: 'IBM', source });
		expect(text).toContain('    - [Brackets \\[and\\] "quotes"](https://example.com/a_%28b%29?q=1 "She said \\"hi\\" \\\\ bye")');
		const [kept] = parseGraph(text).sources;
		expect(kept.topic).toBe('IBM');
		expect(kept.source.title).toBe(source.title);
		expect(kept.source.cited_text).toBe(source.cited_text);
		expect(editorGraph(parseGraph(text)).nodes.at(-1)).toMatchObject({ type: 'citation', parent: 'IBM', title: source.title });
		expect(editGraph(text, { edit: 'add-source', topic: 'IBM', source: page('https://www.example.com/a_%28b%29/?q=1') })).toBe(text);
		expect(editGraph(text, { edit: 'remove-source', topic: 'IBM', url: source.url })).toBe(SMALL);
	});

	test('only web addresses become links', () => {
		expect(parseGraph('- Work\n  - [x](javascript:alert(1))\n').sources).toEqual([]);
	});
});

describe('graph edits', () => {
	test('text added under a topic nests there; added on its own it waits unconnected', () => {
		expect(editGraph(SMALL, { edit: 'add-topic', name: 'Watson', parent: 'IBM' })).toContain('  - IBM\n    - Watson\n');
		const alone = editGraph(SMALL, { edit: 'add-topic', name: '  Gardening  ' });
		expect(alone).toContain('## Unconnected\n- Gardening\n');
		expect(graphView(parseGraph(alone)).nodes.at(-1)).toMatchObject({ id: 'Gardening', parent: null, type: 'node' });
	});

	test('a connection drawn from a loose topic hangs it off the one already in the tree', () => {
		const alone = editGraph(SMALL, { edit: 'add-topic', name: 'Gardening' });
		const joined = editGraph(alone, { edit: 'connect', source: 'Gardening', target: 'Research' });
		expect(joined).toContain('- Research\n  - Knowledge management\n  - Gardening\n');
		expect(joined).not.toContain('---');
	});

	test('a connection between two nested topics is written as an arrow, once', () => {
		const joined = editGraph(SMALL, { edit: 'connect', source: 'IBM', target: 'Knowledge management' });
		expect(joined).toContain('## Cross-links\n<!-- Format: source -> target -->\n- IBM -> Knowledge management\n');
		expect(editGraph(joined, { edit: 'connect', source: 'Knowledge management', target: 'IBM' })).toBe(joined);
		expect(editGraph(joined, { edit: 'disconnect', source: 'Knowledge management', target: 'IBM' })).toBe(SMALL);
	});

	test('removing a topic takes its connections and pages, and what hung only from it is left unconnected', () => {
		let text = editGraph(SMALL, { edit: 'add-source', topic: 'Research', source: page('https://example.com/') }, { edit: 'connect', source: 'IBM', target: 'Knowledge management' });
		text = editGraph(text, { edit: 'remove-topic', id: 'Research' });
		expect(text).not.toContain('Research');
		expect(text).not.toContain('example.com');
		// Knowledge management lost its place in the list, so the arrow from IBM becomes its place.
		expect(text).toBe('- Work\n  - IBM\n    - Knowledge management\n');
		expect(editGraph(SMALL, { edit: 'remove-topic', id: 'Casey' })).toBe(SMALL);
	});

	test('renaming carries connections and pages, and refuses a name in use', () => {
		const text = editGraph(SMALL, { edit: 'add-source', topic: 'IBM', source: page('https://example.com/') });
		const renamed = editGraph(text, { edit: 'rename-topic', id: 'IBM', name: 'Big Blue' });
		expect(renamed).toContain('  - Big Blue\n    - [A page](https://example.com/)\n');
		expect(editGraph(text, { edit: 'rename-topic', id: 'IBM', name: 'Research' })).toBe(text);
	});

	test('names the file could not hold are refused', () => {
		for (const name of ['', '   ', 'a -> b', '---', '[x](https://example.com)', 'citation:x', 'x'.repeat(201)]) expect(topicName(name)).toBeNull();
		expect(topicName('  AI   Agents ')).toBe('AI Agents');
	});

	test('cleanGraph refuses what is not a graph', () => {
		expect(cleanGraph('hello')).toBeNull();
		expect(cleanGraph(42)).toBeNull();
		expect(cleanGraph(`- ${'x'.repeat(70000)}`)).toBeNull();
		expect(cleanGraph('- Work\n\n\n  - IBM')).toBe('- Work\n  - IBM\n');
	});
});

describe('saved graph', () => {
	const built = SMALL;
	const next = editGraph(SMALL, { edit: 'add-topic', name: 'Art' });

	test('the saved copy is drawn only over a build that is one of its earlier versions', () => {
		expect(currentGraph(built, null)).toBe(built);
		expect(currentGraph(built, { markdown: next, replaces: [graphHash(built)] })).toBe(next);
		// A build made from a file edited some other way is newer than the save.
		expect(currentGraph('- Elsewhere\n', { markdown: next, replaces: [graphHash(built)] })).toBe('- Elsewhere\n');
		expect(currentGraph(next, { markdown: next, replaces: [graphHash(built)] })).toBe(next);
	});

	test('each save remembers the versions before it', async () => {
		const objects = new Map<string, string>();
		const bucket = { get: async (key: string) => (objects.has(key) ? { json: async () => JSON.parse(objects.get(key)!) } : null), put: async (key: string, body: string) => void objects.set(key, body) } as unknown as R2Bucket;
		expect(await readGraph(bucket)).toBeNull();
		await writeGraph(bucket, next, graphHash(built));
		const third = editGraph(next, { edit: 'add-topic', name: 'Education' });
		const saved = await writeGraph(bucket, third, graphHash(built));
		expect(saved.replaces).toEqual([graphHash(next), graphHash(built)]);
		expect(currentGraph(built, await readGraph(bucket))).toBe(third);
	});

	test('pages kept as "Always show" join the file once, and then stop being kept apart', () => {
		const pinned = { IBM: [page('https://example.com/a')], Gone: [page('https://example.com/b')] };
		const fresh = sourcesToAdd(SMALL, pinned);
		expect(Object.keys(fresh)).toEqual(['IBM']);
		const text = withSources(SMALL, fresh);
		expect(sourcesToAdd(text, pinned)).toEqual({});
		expect(withoutSaved({ ...emptyCuration(), pinned }, text).pinned).toEqual({ Gone: pinned.Gone });
	});

	test('a save is one commit to the content repository, and none when nothing changed', async () => {
		const calls: { url: string; method: string; body?: Record<string, unknown> }[] = [];
		let stored: string | null = null;
		const fetcher = async (url: string, init: RequestInit) => {
			calls.push({ url, method: init.method ?? 'GET', body: init.body ? JSON.parse(String(init.body)) : undefined });
			if (init.method === 'PUT') {
				stored = atob(JSON.parse(String(init.body)).content);
				return Response.json({ content: { sha: 'blob2' }, commit: { sha: 'commit1' } });
			}
			return stored === null ? new Response('', { status: 404 }) : Response.json({ type: 'file', path: GRAPH_CONTENT_PATH, sha: 'blob1', encoding: 'base64', content: btoa(stored) });
		};
		const config = { owner: 'caseyg', repo: 'caseyagollan-content', branch: 'main', token: 'x' };
		expect(await commitGraph(config, SMALL, fetcher)).toBe('commit1');
		expect(calls.at(-1)).toMatchObject({ method: 'PUT', url: 'https://api.github.com/repos/caseyg/caseyagollan-content/contents/pages/home/graph.md' });
		expect(calls.at(-1)!.body!.sha).toBeUndefined();
		expect(await commitGraph(config, SMALL, fetcher)).toBeNull();
		await commitGraph(config, `${SMALL}- Art\n`, fetcher);
		expect(calls.at(-1)!.body).toMatchObject({ sha: 'blob1', branch: 'main', message: 'Update homepage graph' });
	});
});

describe('moving a topic', () => {
	const file = '- Art\n  - Teaching\n    - Projects\n- Design\n';
	test('nests it, with what hangs off it, under another topic', () => {
		expect(editGraph(file, { edit: 'move-topic', id: 'Teaching', parent: 'Design' })).toBe('- Art\n- Design\n  - Teaching\n    - Projects\n');
	});
	test('up to Casey', () => {
		expect(parseGraph(editGraph(file, { edit: 'move-topic', id: 'Projects', parent: 'Casey' })).links).toContainEqual({ source: 'Casey', target: 'Projects', cross: false });
	});
	test('never under itself or what hangs off it', () => {
		expect(editGraph(file, { edit: 'move-topic', id: 'Art', parent: 'Projects' })).toBe(editGraph(file));
		expect(editGraph(file, { edit: 'move-topic', id: 'Art', parent: 'Art' })).toBe(editGraph(file));
	});
});
