// The homepage graph as the build has it. Casey edits it on the homepage, which saves the file to
// the content repository (`pages/home/graph.md`); until one is saved there, the copy beside this
// file stands.

import fallback from './graph.md?raw';
import { graphView, parseGraph } from '$lib/graph-markdown';

export type { Node, Link } from '$lib/graph-markdown';

const saved = import.meta.glob<string>('/content/pages/home/graph.md', { query: '?raw', import: 'default', eager: true });

/** The graph file this build was made with. */
export const GRAPH_MARKDOWN: string = Object.values(saved)[0] ?? fallback;

const { nodes: allNodes, links: allLinks } = graphView(parseGraph(GRAPH_MARKDOWN));

export { allLinks, allNodes };
