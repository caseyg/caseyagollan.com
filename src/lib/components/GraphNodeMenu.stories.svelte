<script module lang="ts">
	import { defineMeta } from '@storybook/addon-svelte-csf';
	import GraphNodeMenu from './GraphNodeMenu.svelte';

	const { Story } = defineMeta({ title: 'Site/GraphNodeMenu', component: GraphNodeMenu, parameters: { docs: { story: { height: '360px' } } } });
</script>

<script lang="ts">
	import SkillsGraph from './SkillsGraph.svelte';
	import { applyAction, curateInsights, emptyCuration, isPinned, type GraphCuration } from '$lib/graph-curation';
	import type { InsightResponse } from '$lib/insight-types';
	import type { Node } from '$lib/data/graph-data';

	let linkMenu: GraphNodeMenu | undefined = $state();
	let topicMenu: GraphNodeMenu | undefined = $state();
	let graphMenu: GraphNodeMenu | undefined = $state();
	let log = $state<string[]>([]);
	const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

	const logged = {
		onPin: (topic: string, url: string) => { log = [`pin ${url} under ${topic}`, ...log]; },
		onUnpin: (topic: string, url: string) => { log = [`unpin ${url} from ${topic}`, ...log]; },
		onBlockUrl: (url: string) => { log = [`block ${url}`, ...log]; },
		onBlockDomain: (url: string) => { log = [`block domain of ${url}`, ...log]; },
		onAttach: async (topic: string, url: string) => {
			await wait(600);
			if (url.includes('fail')) throw new Error('That page couldn’t be reached.');
			log = [`attach ${url} to ${topic}`, ...log];
		}
	};
	// The changes to the graph itself the owner's menu also offers.
	const editing = {
		onAddTopic: (parent: string, name: string) => { if (name === 'Research') throw new Error('There is already a Research.'); log = [`add ${name} under ${parent}`, ...log]; },
		onConnectTo: (topic: string, to: string) => { log = [`connect ${topic} to ${to}`, ...log]; },
		onConnectLink: (from: string, url: string, to: string) => { log = [`show ${url} under ${to} too`, ...log]; },
		onMoveTopic: (topic: string, to: string) => { log = [`move ${topic} under ${to}`, ...log]; },
		onRename: (topic: string, name: string) => { log = [`rename ${topic} to ${name}`, ...log]; },
		onRemoveTopic: (topic: string) => { log = [`remove ${topic}`, ...log]; },
		onConnect: (topic: string) => { log = [`connect from ${topic}`, ...log]; },
		onDisconnect: (source: string, target: string) => { log = [`disconnect ${source} and ${target}`, ...log]; },
		onMoveLink: (from: string, url: string, to: string) => { log = [`move ${url} from ${from} to ${to}`, ...log]; },
		onRemoveLink: (topic: string, url: string) => { log = [`remove ${url} from ${topic}`, ...log]; },
		onKeepTopic: (parent: string, name: string) => { log = [`keep ${name} under ${parent}`, ...log]; },
		onHideTopic: (name: string) => { log = [`never suggest ${name}`, ...log]; }
	};
	let editMenu: GraphNodeMenu | undefined = $state();

	const at = (event: Pick<MouseEvent, 'clientX' | 'clientY'>) => ({ x: event.clientX, y: event.clientY });

	// The graph story keeps its own curation, as the homepage does in a preview.
	let curation: GraphCuration = $state(emptyCuration());
	const research = new Map<string, InsightResponse>([[
		'Research',
		{ sources: [
			{ url: 'https://www.researchops.community/', title: 'ResearchOps Community', page_age: null, cited_text: 'A global community of research operations practitioners.' },
			{ url: 'https://example.com/a-page-to-hide', title: 'A page to hide', page_age: null, cited_text: null }
		] }
	]]);
	const insights = $derived(curateInsights(research, curation));
	const local = {
		onPin: (topic: string, url: string) => { curation = applyAction(curation, { action: 'pin', topic, source: { url, title: new URL(url).hostname, page_age: null, cited_text: null } }); },
		onUnpin: (topic: string, url: string) => { curation = applyAction(curation, { action: 'unpin', topic, url }); },
		onBlockUrl: (url: string) => { curation = applyAction(curation, { action: 'block-url', url }); },
		onBlockDomain: (url: string) => { curation = applyAction(curation, { action: 'block-domain', url }); },
		onAttach: async (topic: string, url: string) => { curation = applyAction(curation, { action: 'pin', topic, source: { url, title: new URL(url).hostname, page_age: null, cited_text: null } }); }
	};
	function onNodeContextMenu(node: Node, event: Pick<MouseEvent, 'clientX' | 'clientY'>) {
		if (node.type === 'citation' && node.url && node.parent) graphMenu?.open({ kind: 'url', topic: node.parent, url: node.url, pinned: isPinned(node.parent, node.url, curation) }, at(event));
		else if (node.type !== 'loading') graphMenu?.open({ kind: 'topic', topic: node.id }, at(event));
	}
</script>

<!-- The owner's menu for a link (citation) node in the homepage graph: always show it under its topic, or never show the link or its whole site. -->
<Story asChild name="Link node">
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); linkMenu?.open({ kind: 'url', topic: 'Research', url: 'https://www.researchops.community/', pinned: false }, at(event)); }}>Right-click this link node</button>
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); linkMenu?.open({ kind: 'url', topic: 'Research', url: 'https://www.researchops.community/', pinned: true }, at(event)); }}>Right-click a pinned link node</button>
	<GraphNodeMenu bind:this={linkMenu} {...logged} />
	<ol class="log">{#each log as line, i (i)}<li>{line}</li>{/each}</ol>
</Story>

<!-- The owner's menu for a topic (text) node with no editing handlers: add a link, fetched now and shown under the topic from then on. Try a URL containing “fail” to see the error. -->
<Story asChild name="Topic node">
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); topicMenu?.open({ kind: 'topic', topic: 'Research' }, at(event)); }}>Right-click this topic node</button>
	<GraphNodeMenu bind:this={topicMenu} {...logged} />
	<ol class="log">{#each log as line, i (i)}<li>{line}</li>{/each}</ol>
</Story>

<!-- With the handlers that change the graph itself: a topic (add text or a link, connect, rename, remove), Casey in the middle, a suggested topic (keep), a link the graph file holds (move to another topic, picked from the graph's topics as it is typed, or remove) and a connection (remove). Adding “Research” shows the error. -->
<Story asChild name="Editing the graph">
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); editMenu?.open({ kind: 'topic', topic: 'Research' }, at(event)); }}>Topic</button>
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); editMenu?.open({ kind: 'topic', topic: 'Casey', center: true }, at(event)); }}>Casey</button>
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); editMenu?.open({ kind: 'topic', topic: 'Field research', suggestedUnder: 'Research' }, at(event)); }}>Suggested topic</button>
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); editMenu?.open({ kind: 'url', topic: 'Research', url: 'https://obsidian.md/', pinned: false, inFile: true }, at(event)); }}>Link in the graph file</button>
	<button class="node" oncontextmenu={(event) => { event.preventDefault(); editMenu?.open({ kind: 'edge', source: 'Research', target: 'Knowledge management' }, at(event)); }}>Connection</button>
	<GraphNodeMenu bind:this={editMenu} {...logged} {...editing} topics={['Casey', 'Art', 'Design', 'Research', 'Knowledge management']} />
	<ol class="log">{#each log as line, i (i)}<li>{line}</li>{/each}</ol>
</Story>

<!-- The menu on the real graph, focused on Research with two sources. Changes stay in this story, with the note previews show. -->
<Story asChild name="On the graph" parameters={{ docs: { story: { height: '520px' } } }}>
	<div class="graph">
		<SkillsGraph focusNodeId="Research" insightsData={insights} {onNodeContextMenu} />
	</div>
	<GraphNodeMenu bind:this={graphMenu} {...local} note="Preview only: not saved." />
</Story>

<style>
	.node { margin: var(--space-2); padding: var(--space-3) var(--space-4); border: 1px dashed var(--border-strong); border-radius: var(--radius-sm); background: none; color: var(--text-primary); font: inherit; }
	.log { color: var(--text-secondary); font-size: var(--fs-sm); }
	.graph { width: 40rem; height: 30rem; }
</style>
