/** Where the saved homepage graph is read and written. */
export const HOME_GRAPH_API = '/api/home/graph';

/** The homepage with its graph open for editing (the signed-in owner only). */
export const HOME_GRAPH_EDIT = '/?graph=edit';

/** Where `?owner=demo` keeps its graph, in the browser. */
const DEMO_KEY = 'home-graph-demo';

export function readDemoGraph(): string | null {
	try { return localStorage.getItem(DEMO_KEY); } catch { return null; }
}

export function writeDemoGraph(markdown: string): void {
	try { localStorage.setItem(DEMO_KEY, markdown); } catch { /* Kept on the page only. */ }
}
