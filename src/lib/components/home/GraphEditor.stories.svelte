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
	zoom. Delete removes what is selected; ⌘Z and ⇧⌘Z undo and redo. The Markdown under the graph is
	what would be saved.
-->
<Story asChild name="Small graph">
	<div class="canvas"><GraphEditor bind:value={small} {describe} /></div>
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
