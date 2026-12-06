<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import GraphEditor from './GraphEditor.svelte';

	const { Story } = defineMeta({ title: 'Site/GraphEditor', component: GraphEditor, parameters: { layout: 'fullscreen' } });
</script>

<script lang="ts">
	import { GRAPH_MARKDOWN } from '$lib/data/graph-data';

	const SMALL = `- Work
  - IBM
  - Management
- Research
  - Knowledge management
    - [Obsidian](https://obsidian.md/ "Sharpen your thinking.")
- Art

---

## Cross-links
<!-- Format: source -> target -->
- Management -> Knowledge management

## Unconnected
- Gardening
`;

	let small = $state(SMALL);
	let whole = $state(GRAPH_MARKDOWN);
	const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
	const found = { Research: { sources: [{ url: 'https://www.researchops.community/', title: 'ResearchOps Community', page_age: null, cited_text: 'A global community of research operations practitioners.' }, { url: 'https://example.com/a-page-to-hide', title: 'A page to hide', page_age: null, cited_text: null }], topics: ['Field research'] } };
	let hidden = $state({ urls: ['https://example.org/hidden-before'], domains: ['spam.example'] });
	const onhide = (what: 'url' | 'domain', url: string) => { hidden = what === 'url' ? { ...hidden, urls: [...hidden.urls, url] } : { ...hidden, domains: [...hidden.domains, new URL(url).hostname] }; };
	const onshow = (what: 'url' | 'domain', value: string) => { hidden = what === 'url' ? { ...hidden, urls: hidden.urls.filter((url) => url !== value) } : { ...hidden, domains: hidden.domains.filter((domain) => domain !== value) }; };
	const describe = async (url: string) => {
		await wait(500);
		return { url, title: `A page at ${new URL(url).hostname}`, page_age: null, cited_text: null };
	};
</script>

<!--
	The homepage graph for its owner to change. Right-click (or hold a finger on) the background to
	add text; a topic to add text or a link under it, connect it, rename or remove it; a link node to
	open, connect or remove it; a connection to remove it. Connect draws a line that follows the
	pointer until a node is pressed (Escape or the background gives up); Shift and a drag from a node
	draws one too. Drag a node to move it, the background to move the view, and scroll or pinch to
	zoom. Pressing a topic folds away what hangs from it, leaving a ring and a count, and pressing it
	again opens it; that is only the editor's view and is never saved. Delete removes what is selected; ⌘Z and ⇧⌘Z undo and redo. The Markdown under the graph is
	what would be saved.
-->
<Story asChild name="Small graph">
	<div class="canvas"><GraphEditor bind:value={small} {describe} /></div>
	<pre>{small}</pre>
</Story>

<!--
	With what the homepage would show beyond the file: links a search found for a topic, wiki pages
	and suggested topics, drawn faint on broken lines. Their menu keeps one (writing it into the
	file) or sets a link or its site never to show; the bar's search button puts them all away, and
	its crossed eye lists what is never shown, each with a way back. A selected link shows its card.
-->
<Story asChild name="Found links and topics">
	<div class="canvas"><GraphEditor bind:value={small} {found} {hidden} {onhide} {onshow} /></div>
	<pre>{small}</pre>
</Story>

<!-- The graph the site is built with, opened on one topic as the homepage's "Edit graph" does. -->
<Story asChild name="Whole graph">
	<div class="canvas tall"><GraphEditor bind:value={whole} focus="Research" /></div>
</Story>

<!-- On a phone: a hold opens the menu, and a tap on a node ends a connection. -->
<Story asChild name="Phone" globals={{ viewport: { value: 'mobile1' } }}>
	<div class="canvas"><GraphEditor bind:value={small} /></div>
</Story>

<style>
	.canvas { height: 28rem; padding: var(--space-3); }
	.tall { height: 40rem; }
	pre { margin: 0 var(--space-3); color: var(--text-secondary); font-size: var(--fs-xs); }
</style>
